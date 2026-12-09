/**
 * Code-drawn service illustrations (design C-14). One module replaces the three
 * duplicated copies in the reference. Selected by Service.visual_type (set in the CMS);
 * falls back to the service icon. Decorative only (aria-hidden).
 *
 * The reference's floating badges carried unverified claims ("4.9 rating",
 * "99 Performance", "99.99% uptime", "SOC-2", "10x output"); neutral labels are used instead.
 */
import { SERVICE_VISUAL_SLOT, useImageSlot } from '../../lib/imageSlots'
import type { Media } from '../../lib/types'
import { useUiText } from '../../lib/uiText'
import { SlotPicture } from './SlotImage'
import { Icon } from '../ui/Icon'

export type VisualType = 'mobile' | 'web' | 'ai' | 'software' | 'game'

const ICON_TO_VISUAL: Record<string, VisualType> = {
  mobile: 'mobile', web: 'web', ai: 'ai', software: 'software', api: 'software', cloud: 'software', game: 'game',
  design: 'web', product: 'mobile',
}

export function visualFor(visualType?: string, icon?: string): VisualType {
  if (visualType && ['mobile', 'web', 'ai', 'software', 'game'].includes(visualType)) return visualType as VisualType
  return ICON_TO_VISUAL[icon ?? ''] ?? 'software'
}

function Badge({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`absolute z-10 px-2.5 py-1 rounded-[8px] bg-white border border-[#E2E8F0] shadow-[0_1px_2px_rgba(0,0,0,0.05)] flex items-center gap-1.5 ${className}`}>
      {children}
    </div>
  )
}

function MobileVisual() {
  return (
    <div className="relative w-full h-full flex items-center justify-center p-2">
      <div className="w-[155px] sm:w-[170px] h-[225px] sm:h-[240px] rounded-[26px] bg-white border-[2.5px] border-[#0B132B] shadow-[0_16px_40px_rgba(15,23,42,0.12)] p-2.5 flex flex-col justify-between">
        <div className="w-12 h-3.5 bg-[#0B132B] rounded-full mx-auto mb-1 flex items-center justify-center">
          <span className="w-1.5 h-1.5 rounded-full bg-[#00C4FF] motion-safe:animate-pulse" />
        </div>
        <div className="flex items-center gap-1.5 mb-1 px-0.5">
          <div className="w-5 h-5 rounded-full bg-gradient-to-tr from-[#00D4FF] to-[#0088CC] shrink-0" />
          <div className="space-y-0.5">
            <div className="w-12 h-1.5 bg-[#E2E8F0] rounded-full" />
            <div className="w-7 h-1 bg-[#F1F5F9] rounded-full" />
          </div>
        </div>
        <div className="w-full h-12 rounded-[8px] bg-gradient-to-r from-[#00D4FF] via-[#00A3E0] to-[#0088CC] p-2 flex flex-col justify-center space-y-1 mb-1">
          <div className="w-11 h-1.5 bg-white/90 rounded-full" />
          <div className="w-7 h-1 bg-white/60 rounded-full" />
        </div>
        <div className="grid grid-cols-2 gap-1 mb-1">
          <div className="h-7 rounded-[6px] bg-[#F8FAFC] border border-[#E2E8F0]" />
          <div className="h-7 rounded-[6px] bg-[#E0F7FF]/70 border border-[#00C4FF]/25" />
          <div className="h-7 rounded-[6px] bg-[#F0F9FF] border border-[#E2E8F0]" />
          <div className="h-7 rounded-[6px] bg-[#F8FAFC] border border-[#E2E8F0]" />
        </div>
        <div className="pt-1 border-t border-[#E2E8F0] flex items-center justify-around px-1">
          <div className="w-4 h-1.5 rounded-full bg-[#0088CC]" />
          <div className="w-1.5 h-1.5 rounded-full bg-[#CBD5E1]" />
          <div className="w-1.5 h-1.5 rounded-full bg-[#CBD5E1]" />
          <div className="w-1.5 h-1.5 rounded-full bg-[#CBD5E1]" />
        </div>
      </div>
      <Badge className="top-2 right-2 sm:right-6">
        <span className="w-4 h-4 rounded-[4px] bg-[#E0F7FF] text-[#007DBC] flex items-center justify-center"><Icon name="bell" size={10} strokeWidth={2.2} /></span>
        <span className="space-y-0.5"><span className="block w-10 h-1 bg-[#CBD5E1] rounded-full" /><span className="block w-6 h-0.5 bg-[#E2E8F0] rounded-full" /></span>
      </Badge>
      <Badge className="bottom-3 right-2 sm:right-6">
        <Icon name="mobile" size={11} strokeWidth={2.2} className="text-[#007DBC]" />
        <span className="text-[9.5px] font-mono font-bold text-[#0B132B]">Android · iOS</span>
      </Badge>
    </div>
  )
}

function WebVisual() {
  const t = useUiText()
  return (
    <div className="relative w-full h-full flex items-center justify-center p-2">
      <div className="w-[230px] sm:w-[260px] h-[190px] sm:h-[205px] rounded-[12px] bg-white border border-[#E2E8F0] shadow-[0_16px_40px_rgba(15,23,42,0.1)] p-2.5 sm:p-3 flex flex-col overflow-hidden">
        <div className="flex items-center gap-1.5 pb-2 border-b border-[#E2E8F0] mb-2">
          <span className="w-2 h-2 rounded-full bg-[#EF4444]" />
          <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
          <span className="w-2 h-2 rounded-full bg-[#10B981]" />
          <span className="w-32 h-2.5 rounded-full bg-[#F1F5F9] border border-[#E2E8F0] ml-1.5 px-2 flex items-center text-[7px] font-mono text-[#64748B]">tavqen.com</span>
        </div>
        <div className="flex-1 grid grid-cols-12 gap-2.5 items-stretch">
          <div className="col-span-3 space-y-1.5 pt-0.5">
            <div className="w-full h-2 bg-gradient-to-r from-[#00D4FF] to-[#0088CC] rounded-[4px]" />
            <div className="w-3/4 h-1.5 bg-[#E2E8F0] rounded-[4px]" />
            <div className="w-1/2 h-1.5 bg-[#E2E8F0] rounded-[4px]" />
            <div className="w-4/5 h-1.5 bg-[#E2E8F0] rounded-[4px]" />
          </div>
          <div className="col-span-9 flex flex-col">
            <div className="grid grid-cols-3 gap-1 mb-1.5">
              <div className="h-5 rounded-[4px] bg-[#E0F7FF] border border-[#00C4FF]/30" />
              <div className="h-5 rounded-[4px] bg-[#F8FAFC] border border-[#E2E8F0]" />
              <div className="h-5 rounded-[4px] bg-[#F8FAFC] border border-[#E2E8F0]" />
            </div>
            <div className="flex-1 rounded-[6px] bg-[#F8FAFC] border border-[#E2E8F0] p-1.5 flex items-end">
              <svg className="w-full h-full overflow-visible" viewBox="0 0 150 50" preserveAspectRatio="none">
                <path d="M 5 42 Q 40 35, 75 25 T 145 8" fill="none" stroke="#0088CC" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </div>
          </div>
        </div>
      </div>
      <Badge className="top-2 right-2 sm:right-5">
        <Icon name="zap" size={12} strokeWidth={2.2} className="text-emerald-600" />
        <span className="text-[9.5px] font-mono font-bold text-[#0B132B]">{t('visual.fast_loading')}</span>
      </Badge>
      <Badge className="bottom-3 right-2 sm:right-5">
        <Icon name="monitor" size={12} strokeWidth={2.2} className="text-[#007DBC]" />
        <span className="text-[9.5px] font-mono font-bold text-[#0B132B]">{t('visual.responsive')}</span>
      </Badge>
    </div>
  )
}

/* Reference card frame (ServiceVisuals.tsx / WhatWeBuild.tsx) shared by the AI, software and game cards. */
const CARD_FRAME =
  'w-[230px] sm:w-[260px] h-[190px] sm:h-[205px] rounded-[12px] bg-white border border-[#E2E8F0] shadow-[0_16px_40px_rgba(15,23,42,0.1)] p-2.5 sm:p-3 flex flex-col justify-between overflow-hidden'
/* Reference floating badge: rounded-md, v3 shadow-sm. */
const CARD_BADGE =
  'absolute top-2 right-2 sm:right-5 z-10 px-2.5 py-1 rounded-[6px] bg-white border border-[#E2E8F0] shadow-[0_1px_2px_rgba(0,0,0,0.05)] flex items-center gap-1'
/* Particles riding the wires (SMIL animateMotion, as in the reference). Hidden under reduced motion. */
const PARTICLE = 'motion-reduce:hidden'

/** Direct port of the reference AISolutionsVisual (Neural Engine, three particles on the wires). */
function AiVisual() {
  return (
    <div className="relative w-full h-full flex items-center justify-center p-2">
      <div className={CARD_FRAME}>
        <div className="flex items-center justify-between pb-1.5 border-b border-[#E2E8F0] mb-2">
          <div className="flex items-center gap-1.5">
            <span className="w-4 h-4 rounded-[4px] bg-[#E0F7FF] text-[#0088CC] flex items-center justify-center"><Icon name="bot" size={12} strokeWidth={2} /></span>
            <span className="text-[10px] font-bold text-[#0B132B]">Neural Engine</span>
          </div>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 text-[8.5px] font-mono font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 motion-safe:animate-ping" />
            Active Loop
          </span>
        </div>
        <div className="relative flex-1 rounded-[8px] bg-[#F8FAFC] border border-[#E2E8F0] p-2 flex flex-col justify-between overflow-hidden">
          <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 200 90" fill="none">
            <path d="M 30 45 C 65 45, 65 45, 100 45" stroke="#CBD5E1" strokeWidth="1.8" />
            <path d="M 30 45 C 65 45, 65 45, 100 45" stroke="#00C4FF" strokeWidth="1.8" strokeDasharray="3 3" />
            <circle r="2.8" fill="#0088CC" className={PARTICLE}>
              <animateMotion dur="1.6s" repeatCount="indefinite" path="M 30 45 C 65 45, 65 45, 100 45" />
            </circle>
            <path d="M 100 45 C 135 45, 135 25, 170 25" stroke="#CBD5E1" strokeWidth="1.8" />
            <circle r="2.5" fill="#00C4FF" className={PARTICLE}>
              <animateMotion dur="1.8s" begin="0.3s" repeatCount="indefinite" path="M 100 45 C 135 45, 135 25, 170 25" />
            </circle>
            <path d="M 100 45 C 135 45, 135 68, 170 68" stroke="#CBD5E1" strokeWidth="1.8" />
            <circle r="2.5" fill="#10B981" className={PARTICLE}>
              <animateMotion dur="2s" begin="0.6s" repeatCount="indefinite" path="M 100 45 C 135 45, 135 68, 170 68" />
            </circle>
          </svg>
          <div className="relative z-10 w-fit px-2 py-0.5 rounded-[4px] bg-white border border-[#E2E8F0] text-[7.5px] font-mono text-[#0B132B]">Query Trigger</div>
          <div className="relative z-10 mx-auto w-9 h-9 rounded-full bg-gradient-to-tr from-[#00D4FF] to-[#0088CC] flex items-center justify-center text-white">
            <Icon name="sparkles" size={16} strokeWidth={2} className="motion-safe:animate-pulse" />
          </div>
          <div className="relative z-10 flex justify-between items-center text-[7.5px] font-mono">
            <span className="px-2 py-0.5 rounded-[4px] bg-white border border-[#E2E8F0] text-emerald-600 font-bold">Gemini LLM</span>
            <span className="px-2 py-0.5 rounded-[4px] bg-white border border-[#E2E8F0] text-[#0088CC] font-bold">Vector DB</span>
          </div>
        </div>
      </div>
      <div className={CARD_BADGE}>
        <Icon name="sparkles" size={12} strokeWidth={2} className="text-[#0088CC]" />
        <span className="text-[9.5px] font-bold text-[#0B132B]">AI Automation</span>
      </div>
    </div>
  )
}

/**
 * Direct port of the reference CustomSoftwareVisual. Its unverifiable "99.99%" and
 * "SOC-2 Certified" labels are replaced by neutral ones.
 */
function SoftwareVisual() {
  const t = useUiText()
  return (
    <div className="relative w-full h-full flex items-center justify-center p-2">
      <div className={CARD_FRAME}>
        <div className="flex items-center justify-between pb-1.5 border-b border-[#E2E8F0] mb-2">
          <div className="flex items-center gap-1.5">
            <Icon name="cpu" size={14} strokeWidth={2} className="text-[#0088CC]" />
            <span className="text-[10px] font-bold text-[#0B132B]">{t('visual.architecture')}</span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 text-[8.5px] font-mono font-bold">Live</span>
        </div>
        <div className="space-y-1.5 my-auto">
          <div className="p-1.5 rounded-[6px] bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between">
            <span className="text-[9.5px] font-medium text-[#0B132B]">{t('visual.api_gateway')}</span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          </div>
          <div className="p-1.5 rounded-[6px] bg-[#E0F7FF] border border-[#00C4FF]/30 flex items-center justify-between">
            <span className="text-[9.5px] font-semibold text-[#0088CC]">{t('visual.database')}</span>
            <span className="text-[8.5px] font-mono font-bold text-[#0088CC]">{t('visual.active')}</span>
          </div>
          <div className="p-1.5 rounded-[6px] bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between">
            <span className="text-[9.5px] font-medium text-[#0B132B]">{t('visual.queue')}</span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          </div>
        </div>
        <div className="pt-1.5 border-t border-[#E2E8F0] flex items-center justify-between text-[8.5px] font-mono text-[#64748B]">
          <span>Access controlled</span>
          <span className="text-emerald-600 font-bold">Encrypted</span>
        </div>
      </div>
      <div className={CARD_BADGE}>
        <Icon name="shield" size={12} strokeWidth={2} className="text-[#0088CC]" />
        <span className="text-[9.5px] font-bold text-[#0B132B]">{t('visual.secure')}</span>
      </div>
    </div>
  )
}

/** Direct port of the reference GameDevVisual (static canvas with soft glow; no motion in the reference). */
function GameVisual() {
  const t = useUiText()
  return (
    <div className="relative w-full h-full flex items-center justify-center p-2">
      <div className={CARD_FRAME}>
        <div className="flex items-center justify-between pb-1.5 border-b border-[#E2E8F0] mb-1.5">
          <div className="flex items-center gap-1.5">
            <Icon name="game" size={14} strokeWidth={2} className="text-[#0088CC]" />
            <span className="text-[10px] font-bold text-[#0B132B]">Interactive Canvas</span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 text-[8.5px] font-mono font-bold">60 FPS</span>
        </div>
        <div className="flex-1 rounded-[8px] bg-gradient-to-br from-[#0B132B] to-[#1E293B] p-2 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 bg-[#00C4FF]/25 rounded-full blur-[4px]" />
          <div className="flex items-center justify-between text-[7.5px] font-mono text-[#00C4FF] relative z-10">
            <span>2D/3D ENGINE</span>
            <span>PHYSICS ON</span>
          </div>
          <div className="text-center relative z-10">
            <div className="w-7 h-7 mx-auto rounded-[8px] bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center text-white mb-0.5">
              <Icon name="game" size={14} strokeWidth={2} className="text-[#00C4FF]" />
            </div>
            <span className="text-[8.5px] font-bold text-white tracking-wide">WebGL / Unity Canvas</span>
          </div>
          <div className="flex items-center justify-between text-[7px] font-mono text-slate-400 relative z-10">
            <span>Real-time Sync</span>
            <span className="text-emerald-400 font-bold">Low Latency</span>
          </div>
        </div>
        <div className="pt-1.5 border-t border-[#E2E8F0] flex items-center justify-between text-[8.5px] font-mono text-[#64748B]">
          <span>Engaging UX</span>
          <span className="text-[#0088CC] font-bold">Interactive</span>
        </div>
      </div>
      <div className={CARD_BADGE}>
        <Icon name="sparkles" size={12} strokeWidth={2} className="text-[#0088CC]" />
        <span className="text-[9.5px] font-bold text-[#0B132B]">{t('visual.engine')}</span>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Showcase variants (reference DevelloServicesShowcase preview canvas) */
/* ------------------------------------------------------------------ */

const SHOW_BADGE = 'absolute z-20 px-2 sm:px-2.5 py-1.5 rounded-[12px] bg-white border border-[#E2E8F0] shadow-[0_8px_20px_rgba(15,23,42,0.08)] flex items-center'
const SHOW_FRAME =
  'w-full max-w-[260px] h-[185px] sm:h-[210px] rounded-[12px] bg-white border border-[#E2E8F0] shadow-[0_16px_40px_rgba(15,23,42,0.1)] p-2.5 sm:p-3 flex flex-col justify-between overflow-hidden'

/** Reference showcase "mobile" tab. The ★★★★★ rating pill is replaced by a neutral platform label. */
function MobileShowcase() {
  return (
    <div className="relative w-full h-full flex items-center justify-center py-1">
      <div className="w-[152px] sm:w-[172px] h-[225px] sm:h-[250px] rounded-[26px] bg-white border-[2.5px] border-[#0B132B] shadow-[0_16px_40px_rgba(15,23,42,0.12)] p-2.5 relative flex flex-col justify-between overflow-hidden">
        <div className="w-14 h-3 bg-[#0B132B] rounded-full mx-auto mb-1" />
        <div className="flex items-center gap-1.5 mb-1 px-1">
          <div className="w-5 h-5 rounded-full bg-gradient-to-tr from-[#00D4FF] to-[#0088CC] shrink-0" />
          <div className="space-y-1">
            <div className="w-12 h-1.5 bg-[#E2E8F0] rounded-full" />
            <div className="w-7 h-1 bg-[#F1F5F9] rounded-full" />
          </div>
        </div>
        <div className="w-full h-12 rounded-[12px] bg-gradient-to-r from-[#00D4FF] via-[#00A3E0] to-[#0088CC] p-2 flex flex-col justify-center space-y-1 mb-1">
          <div className="w-12 h-1.5 bg-white/90 rounded-full" />
          <div className="w-8 h-1 bg-white/60 rounded-full" />
        </div>
        <div className="grid grid-cols-2 gap-1.5 mb-1">
          <div className="h-6 sm:h-7 rounded-[8px] bg-[#F8FAFC] border border-[#E2E8F0]" />
          <div className="h-6 sm:h-7 rounded-[8px] bg-[#E0F7FF]/70 border border-[#00C4FF]/25" />
          <div className="h-6 sm:h-7 rounded-[8px] bg-[#F0F9FF] border border-[#E2E8F0]" />
          <div className="h-6 sm:h-7 rounded-[8px] bg-[#F8FAFC] border border-[#E2E8F0]" />
        </div>
        <div className="pt-1 border-t border-[#E2E8F0] flex items-center justify-around px-1">
          <div className="w-4 h-2 rounded-full bg-[#0088CC]" />
          <div className="w-2 h-2 rounded-full bg-[#CBD5E1]" />
          <div className="w-2 h-2 rounded-full bg-[#CBD5E1]" />
          <div className="w-2 h-2 rounded-full bg-[#CBD5E1]" />
        </div>
      </div>
      <div className={`${SHOW_BADGE} top-2 right-1 sm:right-2 gap-1.5`}>
        <div className="w-5 h-5 rounded-[6px] bg-[#E0F7FF] text-[#0088CC] flex items-center justify-center"><Icon name="bell" size={12} strokeWidth={2.5} /></div>
        <div className="space-y-0.5">
          <div className="w-9 sm:w-11 h-1.5 bg-[#CBD5E1] rounded-full" />
          <div className="w-5 sm:w-6 h-1 bg-[#E2E8F0] rounded-full" />
        </div>
      </div>
      <div className={`${SHOW_BADGE} bottom-3 left-1 sm:left-2 gap-1`}>
        <Icon name="mobile" size={11} strokeWidth={2.2} className="text-[#0088CC]" />
        <span className="text-[9.5px] font-mono font-bold text-[#0B132B]">Android · iOS</span>
      </div>
    </div>
  )
}

/** Reference showcase "web" tab. */
function WebShowcase() {
  return (
    <div className="relative w-full h-full flex items-center justify-center py-1">
      <div className={SHOW_FRAME}>
        <div className="flex items-center gap-1.5 pb-2 border-b border-[#E2E8F0] mb-2">
          <span className="w-2 h-2 rounded-full bg-[#EF4444]" />
          <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
          <span className="w-2 h-2 rounded-full bg-[#10B981]" />
          <span className="w-20 h-1.5 bg-[#F1F5F9] rounded-full ml-1.5" />
        </div>
        <div className="flex-1 grid grid-cols-12 gap-2.5 items-stretch">
          <div className="col-span-3 space-y-1.5 pt-0.5">
            <div className="w-full h-2 bg-gradient-to-r from-[#00D4FF] to-[#0088CC] rounded-[4px]" />
            <div className="w-4/5 h-1.5 bg-[#E2E8F0] rounded-[4px]" />
            <div className="w-3/5 h-1.5 bg-[#E2E8F0] rounded-[4px]" />
            <div className="w-4/5 h-1.5 bg-[#E2E8F0] rounded-[4px]" />
          </div>
          <div className="col-span-9 flex flex-col justify-between">
            <div className="grid grid-cols-3 gap-1 mb-1.5">
              <div className="h-5 rounded-[6px] bg-[#E0F7FF] border border-[#00C4FF]/30" />
              <div className="h-5 rounded-[6px] bg-[#F8FAFC] border border-[#E2E8F0]" />
              <div className="h-5 rounded-[6px] bg-[#F8FAFC] border border-[#E2E8F0]" />
            </div>
            <div className="flex-1 rounded-[8px] bg-[#F8FAFC] border border-[#E2E8F0] p-1.5 relative flex items-end">
              <svg className="w-full h-full overflow-visible" viewBox="0 0 160 55" preserveAspectRatio="none">
                <path d="M 5 45 Q 40 40, 80 28 T 155 10" fill="none" stroke="#0088CC" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>
          </div>
        </div>
      </div>
      <div className={`${SHOW_BADGE} bottom-3 left-1 sm:left-2 gap-1.5`}>
        <div className="w-4 h-4 rounded-[6px] bg-emerald-100 text-emerald-600 flex items-center justify-center"><Icon name="check" size={10} strokeWidth={3} /></div>
        <div className="w-12 h-1.5 bg-[#CBD5E1] rounded-full" />
      </div>
    </div>
  )
}

/** Reference showcase "ai" tab: animated n8n-style workflow with three particles. "10x Output" is neutralised. */
function AiShowcase() {
  const node = 'absolute rounded-[8px] bg-white border border-[#E2E8F0] p-1 text-center z-10'
  return (
    <div className="relative z-10 w-full h-full flex items-center justify-center py-1">
      <div className="w-full max-w-[285px] bg-white rounded-[12px] sm:rounded-[16px] border border-[#E2E8F0] shadow-[0_4px_6px_-1px_rgba(0,0,0,0.1),0_2px_4px_-2px_rgba(0,0,0,0.1)] p-2.5 sm:p-3 relative overflow-hidden">
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-1.5">
            <span className="px-1.5 py-0.5 rounded-[4px] bg-[#EA4B71]/10 text-[#EA4B71] text-[9px] font-black tracking-tight font-mono">n8n</span>
            <span className="text-[10.5px] font-bold text-[#0B132B]">AI Automation</span>
          </div>
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[8.5px] font-bold font-mono">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 motion-safe:animate-ping" />
            Live Flow
          </span>
        </div>
        <div className="relative h-[135px] sm:h-[140px] rounded-[8px] bg-[#F8FAFC] border border-[#E2E8F0] overflow-hidden p-2">
          <div className="absolute inset-0 opacity-40 pointer-events-none" style={{ backgroundImage: 'radial-gradient(#94A3B8 0.8px, transparent 0.8px)', backgroundSize: '12px 12px' }} />
          <svg viewBox="0 0 270 145" className="absolute inset-0 w-full h-full pointer-events-none" fill="none">
            <path d="M 55 52 C 78 52, 78 52, 100 52" stroke="#CBD5E1" strokeWidth="1.8" />
            <path d="M 55 52 C 78 52, 78 52, 100 52" stroke="#00C4FF" strokeWidth="1.8" strokeDasharray="3 3" />
            <circle r="2.8" fill="#0088CC" className={PARTICLE}>
              <animateMotion dur="1.8s" repeatCount="indefinite" path="M 55 52 C 78 52, 78 52, 100 52" />
            </circle>
            <path d="M 165 46 C 185 46, 185 30, 205 30" stroke="#CBD5E1" strokeWidth="1.8" />
            <circle r="2.5" fill="#00C4FF" className={PARTICLE}>
              <animateMotion dur="1.9s" begin="0.3s" repeatCount="indefinite" path="M 165 46 C 185 46, 185 30, 205 30" />
            </circle>
            <path d="M 165 58 C 185 58, 185 78, 205 78" stroke="#CBD5E1" strokeWidth="1.8" />
            <circle r="2.5" fill="#10B981" className={PARTICLE}>
              <animateMotion dur="2.1s" begin="0.6s" repeatCount="indefinite" path="M 165 58 C 185 58, 185 78, 205 78" />
            </circle>
          </svg>
          <div className={`${node} left-1.5 top-[28px] w-[48px] sm:w-[50px]`}>
            <div className="w-4 h-4 mx-auto rounded-[4px] bg-[#EA4B71]/10 text-[#EA4B71] flex items-center justify-center mb-0.5"><Icon name="zap" size={10} strokeWidth={2.4} /></div>
            <p className="text-[7.5px] font-bold text-[#0B132B]">Trigger</p>
          </div>
          <div className="absolute left-1/2 -translate-x-1/2 top-[22px] w-[68px] sm:w-[70px] rounded-[8px] bg-white border-2 border-[#00C4FF] p-1.5 text-center z-10">
            <div className="w-5 h-5 mx-auto rounded-[6px] bg-[#E0F7FF] text-[#0088CC] flex items-center justify-center mb-0.5"><Icon name="bot" size={12} strokeWidth={2} /></div>
            <p className="text-[8px] font-extrabold text-[#0B132B]">AI Agent</p>
            <span className="block text-[6.5px] text-[#0088CC] font-mono">LLM Brain</span>
          </div>
          <div className={`${node} right-1.5 top-[12px] w-[50px] sm:w-[54px]`}>
            <div className="w-3.5 h-3.5 mx-auto rounded-[4px] bg-emerald-50 text-emerald-600 flex items-center justify-center mb-0.5"><Icon name="check" size={8} strokeWidth={2.4} /></div>
            <p className="text-[7.5px] font-bold text-[#0B132B]">CRM Sync</p>
          </div>
          <div className={`${node} right-1.5 top-[58px] w-[50px] sm:w-[54px]`}>
            <div className="w-3.5 h-3.5 mx-auto rounded-[4px] bg-[#E0F7FF] text-[#0088CC] flex items-center justify-center mb-0.5"><Icon name="sparkles" size={8} strokeWidth={2.4} /></div>
            <p className="text-[7.5px] font-bold text-[#0B132B]">Alert Bot</p>
          </div>
          <div className="absolute left-2.5 bottom-1.5 px-2 py-0.5 rounded-full bg-white border border-[#E2E8F0] flex items-center gap-1 z-10">
            <span className="w-1.5 h-1.5 rounded-full bg-[#00C4FF]" />
            <span className="text-[7.5px] font-bold text-[#0B132B]">Autonomous Nodes</span>
          </div>
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[9px] font-mono text-[#64748B]">
          <span>Agentic Loop</span>
          <span className="text-emerald-600 font-bold">Automated</span>
        </div>
      </div>
    </div>
  )
}

/** Reference showcase "software" tab. "99.99% Uptime" / "SOC-2 Ready" are neutralised. */
function SoftwareShowcase() {
  const t = useUiText()
  const row = 'p-1.5 rounded-[8px] flex items-center justify-between gap-2'
  return (
    <div className="relative w-full h-full flex items-center justify-center py-1">
      <div className={SHOW_FRAME}>
        <div className="flex items-center justify-between pb-1.5 border-b border-[#E2E8F0]">
          <span className="text-[10.5px] font-bold text-[#0B132B]">Enterprise Software</span>
          <span className="px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-600 text-[8.5px] font-bold font-mono">Monitored</span>
        </div>
        <div className="space-y-1.5 my-auto">
          <div className={`${row} bg-[#F8FAFC] border border-[#E2E8F0]`}>
            <span className="text-[9.5px] sm:text-[10px] font-medium text-[#0B132B] truncate">{t('visual.api_gateway')}</span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
          </div>
          <div className={`${row} bg-[#E0F7FF] border border-[#00C4FF]/30`}>
            <span className="text-[9.5px] sm:text-[10px] font-semibold text-[#0088CC] truncate">{t('visual.database')}</span>
            <span className="text-[9px] font-mono font-bold text-[#0088CC] shrink-0">Synced</span>
          </div>
          <div className={`${row} bg-[#F8FAFC] border border-[#E2E8F0]`}>
            <span className="text-[9.5px] sm:text-[10px] font-medium text-[#0B132B] truncate">{t('visual.queue')}</span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
          </div>
        </div>
        <div className="pt-1.5 border-t border-[#E2E8F0] flex items-center justify-between text-[9px] font-mono text-[#64748B]">
          <span>Access controlled</span>
          <span className="text-emerald-600 font-bold">End-to-End Scalable</span>
        </div>
      </div>
      <div className="absolute top-2 right-1 sm:right-2 px-2.5 py-1 rounded-[8px] bg-white border border-[#E2E8F0] shadow-[0_4px_6px_-1px_rgba(0,0,0,0.1),0_2px_4px_-2px_rgba(0,0,0,0.1)] flex items-center gap-1 z-20">
        <Icon name="shield" size={12} strokeWidth={2} className="text-[#0088CC]" />
        <span className="text-[10px] font-bold text-[#0B132B]">{t('visual.secure')}</span>
      </div>
    </div>
  )
}

/** Reference showcase "game" tab. */
function GameShowcase() {
  const t = useUiText()
  return (
    <div className="relative w-full h-full flex items-center justify-center py-1">
      <div className={SHOW_FRAME}>
        <div className="flex items-center justify-between pb-1.5 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-1.5">
            <Icon name="game" size={14} strokeWidth={2} className="text-[#0088CC]" />
            <span className="text-[10.5px] font-bold text-[#0B132B]">Interactive Engine</span>
          </div>
          <span className="px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-600 text-[8.5px] font-bold font-mono">60 FPS</span>
        </div>
        <div className="flex-1 rounded-[8px] bg-gradient-to-br from-[#0B132B] to-[#1E293B] my-1.5 p-2 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 bg-[#00C4FF]/25 rounded-full blur-md" />
          <div className="flex items-center justify-between text-[8px] font-mono text-[#00C4FF] relative z-10">
            <span>RENDER: 3D / 2D</span>
            <span>PHYSICS: ACTIVE</span>
          </div>
          <div className="text-center relative z-10">
            <div className="w-8 h-8 mx-auto rounded-[8px] bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center text-white mb-1 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
              <Icon name="game" size={16} strokeWidth={2} className="text-[#00C4FF]" />
            </div>
            <span className="text-[9px] font-bold text-white tracking-wide">WebGL / Unity / Canvas</span>
          </div>
          <div className="flex items-center justify-between text-[7.5px] font-mono text-slate-400 relative z-10">
            <span>Multiplayer Sync</span>
            <span className="text-emerald-400">Low Latency</span>
          </div>
        </div>
        <div className="pt-1.5 border-t border-[#E2E8F0] flex items-center justify-between text-[9px] font-mono text-[#64748B]">
          <span>Cross-Platform</span>
          <span className="text-[#0088CC] font-bold">Engaging UX</span>
        </div>
      </div>
      <div className="absolute top-2 right-1 sm:right-2 px-2.5 py-1 rounded-[8px] bg-white border border-[#E2E8F0] shadow-[0_4px_6px_-1px_rgba(0,0,0,0.1),0_2px_4px_-2px_rgba(0,0,0,0.1)] flex items-center gap-1 z-20">
        <Icon name="sparkles" size={12} strokeWidth={2} className="text-[#0088CC]" />
        <span className="text-[10px] font-bold text-[#0B132B]">{t('visual.engine')}</span>
      </div>
    </div>
  )
}

export type VisualVariant = 'card' | 'showcase'

const CARDS: Record<VisualType, () => React.JSX.Element> = { mobile: MobileVisual, web: WebVisual, ai: AiVisual, software: SoftwareVisual, game: GameVisual }
const SHOWCASE: Record<VisualType, () => React.JSX.Element> = { mobile: MobileShowcase, web: WebShowcase, ai: AiShowcase, software: SoftwareShowcase, game: GameShowcase }

/**
 * `card`: reference ServiceVisuals / WhatWeBuild illustrations (service cards, detail page).
 * `showcase`: reference DevelloServicesShowcase preview canvas (Services hero).
 */
export function ServiceVisual({ type, variant = 'card' }: { type: VisualType; variant?: VisualVariant }) {
  const Visual = (variant === 'showcase' ? SHOWCASE : CARDS)[type]
  return (
    <div aria-hidden="true" className="w-full h-full select-none">
      <Visual />
    </div>
  )
}

/** Soft gradient canvas with dot grid used behind service visuals. */
export function VisualCanvas({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`relative overflow-hidden rounded-[26px] border border-[#E2E8F0] bg-gradient-to-br from-[#F8FAFC] via-[#F0F9FF] to-[#E0F7FF]/50 shadow-[0_16px_45px_rgba(15,23,42,0.06)] ${className}`}>
      <div className="absolute inset-0 tq-dot-grid opacity-60" aria-hidden="true" />
      <div className="relative h-full">{children}</div>
    </div>
  )
}

/**
 * The illustration for a service: the service's own image (Admin → Services) if
 * set, else the replacement chosen for its visual type (Admin → Website images),
 * else the animated built-in illustration. Pictures fit inside the same frame.
 */
export function ServiceArt({ service, variant = 'card' }: { service: { visual_type?: string; icon?: string; image?: Media | null }; variant?: VisualVariant }) {
  const type = visualFor(service.visual_type, service.icon)
  const slot = useImageSlot(SERVICE_VISUAL_SLOT[type])
  const value = service.image?.url ? { ...slot, image: service.image, mobile_image: null } : slot
  return (
    <SlotPicture value={value} className="relative w-full h-full object-contain rounded-xl">
      <ServiceVisual type={type} variant={variant} />
    </SlotPicture>
  )
}
