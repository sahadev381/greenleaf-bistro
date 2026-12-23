import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Monitor,
  RotateCcw,
  Save,
  Smartphone,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { STOREFRONT_GALLERY } from '../data/starterWorkbook';
import { DEFAULT_FRONTPAGE, type AppView, type FrontpageConfig } from '../types';

interface FrontpageBuilderViewProps {
  onNavigate: (view: AppView) => void;
}

export function FrontpageBuilderView({ onNavigate }: FrontpageBuilderViewProps) {
  const { frontpage, settings, saveFrontpage, notify } = useRestaurant();
  const [draft, setDraft] = useState<FrontpageConfig>(frontpage);
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');
  const [activeTab, setActiveTab] = useState<'hero' | 'menu' | 'story' | 'footer'>('hero');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(frontpage);
  }, [frontpage]);

  const setField = <K extends keyof FrontpageConfig>(key: K, value: FrontpageConfig[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handlePublish = async () => {
    setSaving(true);
    try {
      await saveFrontpage(draft);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setDraft(DEFAULT_FRONTPAGE);
    notify('Draft reset to defaults. Click Publish Live to save.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#121A16]">Frontpage Builder</h2>
          <p className="text-sm text-[#4B5B54]">
            Customize your public storefront banner, hero, photos, menu toggles, brand story, and footer live.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium text-[#4B5B54] hover:text-[#121A16] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
          <button
            onClick={() => onNavigate('storefront')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium text-[#121A16] hover:bg-[#EFF4F1] cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[#047857]" /> Open Storefront
          </button>
          <button
            onClick={() => void handlePublish()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> {saving ? 'Publishing...' : 'Publish Live'}
          </button>
        </div>
      </div>

      <div className="grid xl:grid-cols-12 gap-6 items-start">
        {/* Left Controls */}
        <div className="xl:col-span-5 bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
          <div className="grid grid-cols-4 border-b border-[#DCE3DF] bg-[#F6F8F7] text-xs font-medium">
            {(
              [
                ['hero', 'Banner & Hero'],
                ['menu', 'Menu'],
                ['story', 'Our Story'],
                ['footer', 'Footer'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`py-3 text-center transition-colors cursor-pointer ${
                  activeTab === id
                    ? 'bg-white text-[#047857] border-b-2 border-[#047857] font-semibold'
                    : 'text-[#4B5B54] hover:text-[#121A16]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="p-5 space-y-4 text-xs">
            {activeTab === 'hero' && (
              <>
                <label className="flex items-center justify-between p-3 rounded-lg bg-[#F6F8F7] border border-[#DCE3DF] cursor-pointer">
                  <span className="font-medium text-[#121A16]">Show Announcement Banner</span>
                  <input
                    type="checkbox"
                    checked={draft.bannerEnabled}
                    onChange={(e) => setField('bannerEnabled', e.target.checked)}
                    className="accent-[#047857] w-4 h-4"
                  />
                </label>
                {draft.bannerEnabled && (
                  <div>
                    <label className="block font-medium text-[#4B5B54] mb-1">Announcement Text</label>
                    <input
                      value={draft.bannerText}
                      onChange={(e) => setField('bannerText', e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                    />
                  </div>
                )}

                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Eyebrow Tagline</label>
                  <input
                    value={draft.heroEyebrow}
                    onChange={(e) => setField('heroEyebrow', e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Main Headline</label>
                  <input
                    value={draft.heroTitle}
                    onChange={(e) => setField('heroTitle', e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Subheading</label>
                  <textarea
                    rows={3}
                    value={draft.heroSubtitle}
                    onChange={(e) => setField('heroSubtitle', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-[#4B5B54] mb-1">Primary Button</label>
                    <input
                      value={draft.heroPrimaryCta}
                      onChange={(e) => setField('heroPrimaryCta', e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#4B5B54] mb-1">Secondary Button</label>
                    <input
                      value={draft.heroSecondaryCta}
                      onChange={(e) => setField('heroSecondaryCta', e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Info Strip Promo Highlight</label>
                  <input
                    value={draft.promoHighlight}
                    onChange={(e) => setField('promoHighlight', e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-2">Hero Photo</label>
                  <div className="grid grid-cols-5 gap-2 mb-2">
                    {STOREFRONT_GALLERY.map((img) => (
                      <button
                        type="button"
                        key={img.url}
                        onClick={() => setField('heroImageUrl', img.url)}
                        title={img.label}
                        className={`aspect-square rounded-lg overflow-hidden border-2 cursor-pointer ${
                          draft.heroImageUrl === img.url ? 'border-[#047857]' : 'border-[#DCE3DF]'
                        }`}
                      >
                        <img src={img.url} alt={img.label} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                  <input
                    value={draft.heroImageUrl}
                    onChange={(e) => setField('heroImageUrl', e.target.value)}
                    placeholder="/src/assets/images/..."
                    className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono text-[11px]"
                  />
                </div>
              </>
            )}

            {activeTab === 'menu' && (
              <>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Menu Section Title</label>
                  <input
                    value={draft.menuTitle}
                    onChange={(e) => setField('menuTitle', e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Menu Subtitle</label>
                  <textarea
                    rows={2}
                    value={draft.menuSubtitle}
                    onChange={(e) => setField('menuSubtitle', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                  />
                </div>
                {[
                  ['showStockBadge', 'Show remaining stock count on cards'],
                  ['showReserveButton', 'Show "Reserve a Table" buttons'],
                  ['showCustomizeButton', 'Show "Customize" modifier button'],
                ].map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center justify-between p-3 rounded-lg bg-[#F6F8F7] border border-[#DCE3DF] cursor-pointer"
                  >
                    <span className="font-medium text-[#121A16]">{label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(draft[key as keyof FrontpageConfig])}
                      onChange={(e) => setField(key as keyof FrontpageConfig, e.target.checked as never)}
                      className="accent-[#047857] w-4 h-4"
                    />
                  </label>
                ))}
              </>
            )}

            {activeTab === 'story' && (
              <>
                <label className="flex items-center justify-between p-3 rounded-lg bg-[#F6F8F7] border border-[#DCE3DF] cursor-pointer">
                  <span className="font-medium text-[#121A16]">Show About / Story Section</span>
                  <input
                    type="checkbox"
                    checked={draft.storyEnabled}
                    onChange={(e) => setField('storyEnabled', e.target.checked)}
                    className="accent-[#047857] w-4 h-4"
                  />
                </label>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Story Headline</label>
                  <input
                    value={draft.storyTitle}
                    onChange={(e) => setField('storyTitle', e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Story Content</label>
                  <textarea
                    rows={5}
                    value={draft.storyBody}
                    onChange={(e) => setField('storyBody', e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                  />
                </div>
              </>
            )}

            {activeTab === 'footer' && (
              <>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Public Phone</label>
                  <input
                    value={draft.contactPhone}
                    onChange={(e) => setField('contactPhone', e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Public Email</label>
                  <input
                    value={draft.contactEmail}
                    onChange={(e) => setField('contactEmail', e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Instagram / Social Handle</label>
                  <input
                    value={draft.instagramHandle}
                    onChange={(e) => setField('instagramHandle', e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Footer Copyright Note</label>
                  <input
                    value={draft.footerNote}
                    onChange={(e) => setField('footerNote', e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right Live Preview */}
        <div className="xl:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#4B5B54] inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#047857]" /> Live Storefront Preview
            </span>
            <div className="flex items-center gap-1 bg-white border border-[#DCE3DF] rounded-lg p-0.5">
              <button
                onClick={() => setPreviewMode('desktop')}
                className={`p-1.5 rounded cursor-pointer ${previewMode === 'desktop' ? 'bg-[#ECFDF5] text-[#047857]' : 'text-[#6D7D76]'}`}
                aria-label="Desktop preview"
              >
                <Monitor className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setPreviewMode('mobile')}
                className={`p-1.5 rounded cursor-pointer ${previewMode === 'mobile' ? 'bg-[#ECFDF5] text-[#047857]' : 'text-[#6D7D76]'}`}
                aria-label="Mobile preview"
              >
                <Smartphone className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div
            className={`mx-auto bg-white border border-[#DCE3DF] rounded-2xl overflow-hidden transition-all ${
              previewMode === 'mobile' ? 'max-w-[360px]' : 'w-full'
            }`}
          >
            {draft.bannerEnabled && draft.bannerText && (
              <div className="bg-[#064E3B] text-white text-[11px] font-medium text-center px-3 py-2">
                {draft.bannerText}
              </div>
            )}
            <div className="px-4 h-12 border-b border-[#DCE3DF] flex items-center justify-between text-xs">
              <span className="font-display font-bold text-[#121A16]">{settings.restaurantName}</span>
              <span className="px-2.5 py-1 rounded bg-[#047857] text-white text-[10px] font-medium">Bag (0)</span>
            </div>

            <div className={`p-5 grid gap-5 ${previewMode === 'desktop' ? 'grid-cols-12 items-center' : 'grid-cols-1'}`}>
              <div className={previewMode === 'desktop' ? 'col-span-5 space-y-2.5' : 'space-y-2.5'}>
                <p className="text-[10px] font-medium text-[#047857]">{draft.heroEyebrow}</p>
                <h4 className="font-display text-lg font-bold text-[#121A16] leading-tight">
                  {draft.heroTitle}
                </h4>
                <p className="text-[11px] text-[#4B5B54] leading-relaxed">{draft.heroSubtitle}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <span className="px-3 py-1.5 rounded bg-[#047857] text-white text-[10px] font-semibold">
                    {draft.heroPrimaryCta}
                  </span>
                  {draft.showReserveButton && (
                    <span className="px-3 py-1.5 rounded border border-[#DCE3DF] text-[#121A16] text-[10px] font-medium">
                      {draft.heroSecondaryCta}
                    </span>
                  )}
                </div>
              </div>
              <div className={previewMode === 'desktop' ? 'col-span-7' : ''}>
                <div className="aspect-[16/10] rounded-xl overflow-hidden bg-[#EFF4F1] border border-[#DCE3DF]">
                  <img
                    src={draft.heroImageUrl || STOREFRONT_GALLERY[0].url}
                    alt="Hero preview"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>

            <div className="px-5 py-3 bg-[#F6F8F7] border-y border-[#DCE3DF] grid grid-cols-2 sm:grid-cols-4 gap-3 text-[10px]">
              <div>
                <p className="text-[#6D7D76]">Hours</p>
                <p className="font-medium text-[#121A16] truncate">{settings.hours}</p>
              </div>
              <div>
                <p className="text-[#6D7D76]">Location</p>
                <p className="font-medium text-[#121A16] truncate">{settings.address}</p>
              </div>
              <div>
                <p className="text-[#6D7D76]">Promo</p>
                <p className="font-mono font-medium text-[#047857] truncate">{draft.promoHighlight}</p>
              </div>
              <div>
                <p className="text-[#6D7D76]">Options</p>
                <p className="font-medium text-[#121A16]">
                  {draft.showCustomizeButton ? 'Customize On' : 'Quick Add'}
                </p>
              </div>
            </div>

            <div className="p-5 space-y-1">
              <p className="font-display font-bold text-sm text-[#121A16]">{draft.menuTitle}</p>
              <p className="text-[11px] text-[#4B5B54]">{draft.menuSubtitle}</p>
              <div className="pt-2 flex gap-2 text-[10px] text-[#6D7D76]">
                <span className="px-2 py-1 rounded bg-[#F6F8F7] border border-[#DCE3DF]">
                  Stock badge: {draft.showStockBadge ? 'Visible' : 'Hidden'}
                </span>
                <span className="px-2 py-1 rounded bg-[#F6F8F7] border border-[#DCE3DF]">
                  Customize: {draft.showCustomizeButton ? 'On' : 'Off'}
                </span>
              </div>
            </div>

            {draft.storyEnabled && (
              <div className="px-5 py-4 bg-[#ECFDF5]/60 border-t border-[#DCE3DF] space-y-1">
                <p className="font-display font-bold text-xs text-[#121A16]">{draft.storyTitle}</p>
                <p className="text-[11px] text-[#4B5B54] leading-relaxed">{draft.storyBody}</p>
              </div>
            )}

            <div className="px-5 py-3 bg-[#F6F8F7] border-t border-[#DCE3DF] flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#6D7D76]">
              <span>{draft.footerNote}</span>
              <span>
                {draft.contactPhone} · {draft.instagramHandle}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
