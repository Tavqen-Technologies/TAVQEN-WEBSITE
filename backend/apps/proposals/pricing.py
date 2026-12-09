"""The only place proposal money is calculated.

Decimal arithmetic, rounded half-up to 2 places at each line, discount, tax and
schedule amount. Totals sent by API clients are never read.

Rules
-----
* line total      = round(quantity x unit price) - round(that x line discount % / 100)
* An item counts towards the total only when it is one-time and not optional.
  Optional items and recurring items (monthly / quarterly / yearly) get a line
  total, are summed separately (before tax) and never enter subtotal or total.
* subtotal        = sum of the line totals that count
* discount        = PERCENT: round(subtotal x p / 100), 0 <= p <= 100
                    FIXED:   the amount, never more than the subtotal
* taxable amount  = subtotal - discount
* each tax        = round(taxable amount x rate / 100)   (taxes are not compounded)
* total           = taxable amount + sum of taxes
* payment schedule: either all percentages or all fixed amounts (no mixing).
    percentages: each 0 < p <= 100, sum <= 100; amount = round(total x p / 100).
                 When they sum to exactly 100 the last item absorbs rounding so
                 the amounts add up to the total to the paisa/cent.
    amounts:     each > 0, sum <= total.
  "balanced" means percentages sum to 100 or amounts sum to the total. A
  proposal can only be reviewed, approved or sent when its schedule (if any)
  is balanced.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from decimal import ROUND_HALF_UP, Decimal

from rest_framework.exceptions import ValidationError

CENT = Decimal("0.01")
ZERO = Decimal("0.00")
HUNDRED = Decimal("100")
MAX_AMOUNT = Decimal("999999999999.99")  # fits DecimalField(max_digits=14, decimal_places=2)


def money(value) -> Decimal:
    return Decimal(value).quantize(CENT, rounding=ROUND_HALF_UP)


@dataclass
class Item:
    quantity: Decimal
    unit_price: Decimal
    discount_percent: Decimal = ZERO
    is_optional: bool = False
    billing: str = "ONE_TIME"

    @property
    def in_total(self) -> bool:
        return not self.is_optional and self.billing == "ONE_TIME"


@dataclass
class TaxLine:
    name: str
    rate: Decimal
    amount: Decimal = ZERO


@dataclass
class ScheduleLine:
    description: str
    percentage: Decimal | None
    amount: Decimal | None
    due_condition: str = ""


@dataclass
class Totals:
    line_totals: list[Decimal]
    subtotal: Decimal
    discount_amount: Decimal
    taxable_amount: Decimal
    taxes: list[TaxLine]
    tax_total: Decimal
    total: Decimal
    schedule_amounts: list[Decimal] = field(default_factory=list)
    schedule_mode: str = "none"  # none | percentage | amount
    schedule_balanced: bool = True
    schedule_allocated: Decimal = ZERO
    optional_total: Decimal = ZERO  # one-time optional items, before tax, not in total
    recurring: dict[str, Decimal] = field(default_factory=dict)  # billing -> sum of included recurring items, before tax


def calculate(*, items: list, discount_type: str, discount_value: Decimal,
              taxes: list[TaxLine], schedule: list[ScheduleLine]) -> Totals:
    """``items`` are ``Item`` objects (or plain (quantity, unit_price) pairs).
    Raises ValidationError on inconsistent input."""
    items = [i if isinstance(i, Item) else Item(Decimal(i[0]), Decimal(i[1])) for i in items]
    line_totals = []
    counted = ZERO
    optional_total = ZERO
    recurring: dict[str, Decimal] = {}
    for i, item in enumerate(items):
        if item.quantity <= 0:
            raise ValidationError({"line_items": {i: {"quantity": ["Quantity must be greater than zero."]}}})
        if item.unit_price < 0:
            raise ValidationError({"line_items": {i: {"unit_price": ["Unit price cannot be negative."]}}})
        pct = Decimal(item.discount_percent or 0)
        if pct < 0 or pct > HUNDRED:
            raise ValidationError({"line_items": {i: {"discount_percent": ["Use a discount between 0 and 100%."]}}})
        gross = money(item.quantity * item.unit_price)
        net = gross - money(gross * pct / HUNDRED)
        line_totals.append(net)
        if item.in_total:
            counted += net
        elif item.billing != "ONE_TIME" and not item.is_optional:
            recurring[item.billing] = recurring.get(item.billing, ZERO) + net
        elif item.billing == "ONE_TIME":
            optional_total += net
    subtotal = money(counted)

    discount_value = Decimal(discount_value or 0)
    if discount_value < 0:
        raise ValidationError({"discount_value": ["The discount cannot be negative."]})
    if discount_type == "PERCENT":
        if discount_value > HUNDRED:
            raise ValidationError({"discount_value": ["A percentage discount cannot exceed 100%."]})
        discount = money(subtotal * discount_value / HUNDRED)
    elif discount_type == "FIXED":
        if discount_value > subtotal:
            raise ValidationError({"discount_value": ["The discount cannot be larger than the subtotal."]})
        discount = money(discount_value)
    else:
        discount = ZERO
    taxable = subtotal - discount

    tax_lines = []
    for t in taxes:
        if t.rate < 0 or t.rate > HUNDRED:
            raise ValidationError({"tax_rates": [f"{t.name}: the rate must be between 0 and 100%."]})
        tax_lines.append(TaxLine(t.name, t.rate, money(taxable * t.rate / HUNDRED)))
    tax_total = money(sum((t.amount for t in tax_lines), ZERO))
    total = taxable + tax_total
    if total > MAX_AMOUNT:
        raise ValidationError({"line_items": ["The total is too large."]})

    result = Totals(line_totals, subtotal, discount, taxable, tax_lines, tax_total, total,
                    optional_total=optional_total, recurring=recurring)
    _schedule(result, schedule)
    return result


def _schedule(result: Totals, schedule: list[ScheduleLine]) -> None:
    if not schedule:
        return
    has_pct = [s.percentage is not None for s in schedule]
    if any(has_pct) and not all(has_pct):
        raise ValidationError({"payment_schedule": ["Use either percentages or fixed amounts for every payment, not both."]})
    total = result.total
    if all(has_pct):
        result.schedule_mode = "percentage"
        pcts = [Decimal(s.percentage) for s in schedule]
        for i, p in enumerate(pcts):
            if p <= 0 or p > HUNDRED:
                raise ValidationError({"payment_schedule": {i: {"percentage": ["Use a percentage above 0 and up to 100."]}}})
        pct_sum = sum(pcts, Decimal("0"))
        if pct_sum > HUNDRED:
            raise ValidationError({"payment_schedule": [f"The payments add up to {pct_sum.normalize()}%, more than 100%."]})
        amounts = [money(total * p / HUNDRED) for p in pcts]
        result.schedule_balanced = pct_sum == HUNDRED
        if result.schedule_balanced:
            amounts[-1] = total - sum(amounts[:-1], ZERO)
    else:
        result.schedule_mode = "amount"
        amounts = []
        for i, s in enumerate(schedule):
            a = money(s.amount or 0)
            if a <= 0:
                raise ValidationError({"payment_schedule": {i: {"amount": ["Enter an amount greater than zero."]}}})
            amounts.append(a)
        allocated = sum(amounts, ZERO)
        if allocated > total:
            raise ValidationError({"payment_schedule": [f"The payments add up to {allocated}, more than the total of {total}."]})
        result.schedule_balanced = allocated == total
    result.schedule_amounts = amounts
    result.schedule_allocated = sum(amounts, ZERO)
