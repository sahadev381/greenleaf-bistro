import { useRef, useState } from 'react';
import {
  Bell,
  Clock,
  Mic,
  Play,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { formatBytes } from '../utils/displayStore';
import {
  deleteCustomKdsChimeFile,
  KDS_CHIME_PRESETS,
  type KdsChimeSelection,
  type KdsChimeSettings,
  type KdsCustomChimeMeta,
  playKdsChime,
  saveCustomKdsChimeFile,
  testCustomKdsChime,
  unlockKdsAudio,
} from '../utils/kdsChime';
import { voiceEngine } from '../utils/voiceEngine';

interface KdsAudioSettingsPanelProps {
  settings: KdsChimeSettings;
  voiceLang: 'en-US' | 'ne-NP';
  onUpdate: (patch: Partial<KdsChimeSettings>) => void;
  onClose: () => void;
  onTestVoice: (sampleText: string) => void;
  notify: (msg: string, tone?: 'emerald' | 'amber' | 'crimson') => void;
}

export function KdsAudioSettingsPanel({
  settings,
  voiceLang,
  onUpdate,
  onClose,
  onTestVoice,
  notify,
}: KdsAudioSettingsPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const added: KdsCustomChimeMeta[] = [];
      for (const file of Array.from(files)) {
        const meta = await saveCustomKdsChimeFile(file);
        added.push(meta);
      }
      const nextCustom = [...settings.customChimes, ...added];
      onUpdate({ customChimes: nextCustom });
      notify(`Uploaded ${added.length} custom chime${added.length > 1 ? 's' : ''} (stored locally on this tablet).`);
      if (added[0]) {
        void testCustomKdsChime(added[0].id, settings.volume, 1);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not upload audio clip.', 'crimson');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteCustom = async (item: KdsCustomChimeMeta) => {
    await deleteCustomKdsChimeFile(item.id);
    const key: KdsChimeSelection = `custom:${item.id}`;
    const patch: Partial<KdsChimeSettings> = {
      customChimes: settings.customChimes.filter((c) => c.id !== item.id),
    };
    if (settings.preset === key) patch.preset = 'bell';
    if (settings.tableQrPreset === key) patch.tableQrPreset = 'double_ding';
    if (settings.takeawayPreset === key) patch.takeawayPreset = 'marimba';
    onUpdate(patch);
    notify(`Removed "${item.name}".`);
  };

  const renderChannelOptions = () => (
    <>
      <optgroup label="Built-In Synthesized Chimes">
        {KDS_CHIME_PRESETS.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </optgroup>
      {settings.customChimes.length > 0 && (
        <optgroup label="Uploaded Custom Audio Clips">
          {settings.customChimes.map((c) => (
            <option key={c.id} value={`custom:${c.id}`}>
              Custom: {c.name}
            </option>
          ))}
        </optgroup>
      )}
    </>
  );

  const sampleVoiceText =
    voiceLang === 'ne-NP'
      ? 'अर्डर नम्बर १०४, टेबल ४ तयार भयो।'
      : 'Order number 104 for Table 4 is ready.';

  return (
    <div className="bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#DCE3DF]">
        <div>
          <h3 className="font-display text-sm font-bold text-[#121A16]">
            KDS Audio Chimes &amp; Voice Alert Settings
          </h3>
          <p className="text-xs text-[#6D7D76]">
            Built-in offline Web Audio chimes, custom uploaded audio clips (MP3/WAV/OGG), and independent voice alert volume.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 text-[#6D7D76] hover:text-[#121A16] cursor-pointer"
          aria-label="Close chime settings"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Dual Volume Mixers: Chimes vs Voice Alerts */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-[#F6F8F7] border border-[#DCE3DF] space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 font-bold text-[#121A16] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) => onUpdate({ enabled: e.target.checked })}
                className="accent-[#047857]"
              />
              {settings.enabled && settings.volume > 0 ? (
                <Volume2 className="w-4 h-4 text-[#047857]" />
              ) : (
                <VolumeX className="w-4 h-4 text-[#6D7D76]" />
              )}
              <span>Order Chime Volume</span>
            </label>
            <span className="font-mono font-bold text-[#047857] tabular-nums">
              {Math.round(settings.volume * 100)}%
            </span>
          </div>

          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.volume}
            onChange={(e) => {
              const vol = Number(e.target.value);
              onUpdate({ volume: vol });
            }}
            className="w-full accent-[#047857] cursor-pointer"
            aria-label="Order chime volume"
          />

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[#4B5B54]">Repeats:</span>
              {([1, 2, 3] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onUpdate({ repeats: r })}
                  className={`px-2.5 py-1 rounded border font-mono text-[11px] font-bold cursor-pointer ${
                    settings.repeats === r
                      ? 'bg-[#047857] border-[#047857] text-white'
                      : 'bg-white border-[#DCE3DF] text-[#4B5B54]'
                  }`}
                >
                  {r}×
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                unlockKdsAudio();
                playKdsChime(settings, { orderKind: 'standard', repeats: 1 });
              }}
              className="px-2.5 py-1 rounded-md bg-white border border-[#DCE3DF] hover:border-[#047857] text-[11px] font-semibold text-[#121A16] inline-flex items-center gap-1 cursor-pointer"
            >
              <Play className="w-3 h-3" />
              Test Chime
            </button>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#F6F8F7] border border-[#DCE3DF] space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 font-bold text-[#121A16] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.voiceAlertsEnabled}
                onChange={(e) => onUpdate({ voiceAlertsEnabled: e.target.checked })}
                className="accent-[#047857]"
              />
              <Mic className={`w-4 h-4 ${settings.voiceAlertsEnabled ? 'text-[#047857]' : 'text-[#6D7D76]'}`} />
              <span>Voice Alert Volume</span>
            </label>
            <span className="font-mono font-bold text-[#047857] tabular-nums">
              {Math.round(settings.voiceVolume * 100)}%
            </span>
          </div>

          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.voiceVolume}
            onChange={(e) => {
              const vol = Number(e.target.value);
              voiceEngine.setVolume(vol);
              onUpdate({ voiceVolume: vol });
            }}
            className="w-full accent-[#047857] cursor-pointer"
            aria-label="Voice alert volume"
          />

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#6D7D76]">
              Language: <strong className="text-[#121A16]">{voiceLang === 'ne-NP' ? 'Nepali (NE)' : 'English (EN)'}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                voiceEngine.setVolume(settings.voiceVolume);
                onTestVoice(sampleVoiceText);
              }}
              className="px-2.5 py-1 rounded-md bg-white border border-[#DCE3DF] hover:border-[#047857] text-[11px] font-semibold text-[#121A16] inline-flex items-center gap-1 cursor-pointer"
            >
              <Mic className="w-3 h-3" />
              Test Voice
            </button>
          </div>
        </div>
      </div>

      {/* Built-in Preset Cards */}
      <div className="space-y-2">
        <p className="text-xs font-bold text-[#121A16]">Default Kitchen Chime Tone</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {KDS_CHIME_PRESETS.map((p) => {
            const active = settings.preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  unlockKdsAudio();
                  onUpdate({ preset: p.id });
                  playKdsChime(settings, { preset: p.id, repeats: 1 });
                }}
                className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#ECFDF5] border-[#047857]'
                    : 'bg-[#F6F8F7] border-[#DCE3DF] hover:border-[#047857]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className={`text-xs font-bold ${active ? 'text-[#047857]' : 'text-[#121A16]'}`}>
                    {p.label}
                  </span>
                  <Volume2 className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#047857]' : 'text-[#6D7D76]'}`} />
                </div>
                <p className="text-[11px] text-[#6D7D76] mt-1">{p.desc}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Audio Upload Section */}
      <div className="p-4 rounded-xl bg-[#F6F8F7] border border-[#DCE3DF] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-[#121A16]">Custom Uploaded Audio Chimes</p>
            <p className="text-[11px] text-[#6D7D76]">
              Upload MP3, WAV, OGG, or M4A alerts (max 5 MB each). Saved offline on this kitchen tablet.
            </p>
          </div>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="audio/*,.mp3,.wav,.ogg,.m4a,.webm"
              className="hidden"
              onChange={(e) => void handleUpload(e.target.files)}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] disabled:opacity-60 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {uploading ? 'Uploading...' : 'Upload Audio Chime'}
            </button>
          </div>
        </div>

        {settings.customChimes.length === 0 ? (
          <p className="text-xs text-[#6D7D76] py-2 border-t border-[#DCE3DF]">
            No custom audio files uploaded yet. Upload your own chime to assign it to Kitchen, Table QR, or Takeaway alerts.
          </p>
        ) : (
          <div className="divide-y divide-[#DCE3DF] border border-[#DCE3DF] rounded-lg bg-white overflow-hidden">
            {settings.customChimes.map((clip) => {
              const key: KdsChimeSelection = `custom:${clip.id}`;
              const isDefault = settings.preset === key;
              return (
                <div key={clip.id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#121A16] truncate">{clip.name}</p>
                    <p className="text-[10px] text-[#6D7D76] font-mono">
                      {clip.fileName} · {formatBytes(clip.sizeBytes)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        unlockKdsAudio();
                        void testCustomKdsChime(clip.id, settings.volume, 1);
                      }}
                      className="px-2 py-1 rounded border border-[#DCE3DF] bg-[#F6F8F7] hover:border-[#047857] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      Play
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdate({ preset: key });
                        void testCustomKdsChime(clip.id, settings.volume, 1);
                      }}
                      className={`px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                        isDefault
                          ? 'bg-[#047857] border-[#047857] text-white'
                          : 'border-[#DCE3DF] bg-white text-[#4B5B54] hover:border-[#047857]'
                      }`}
                    >
                      {isDefault ? 'Default' : 'Use Default'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCustom(clip)}
                      className="p-1 text-[#6D7D76] hover:text-[#B91C1C] cursor-pointer"
                      aria-label={`Delete ${clip.name}`}
                      title="Delete custom chime"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Per-Channel Assignment */}
      <div className="grid sm:grid-cols-3 gap-3 text-xs">
        <div className="space-y-2 p-3 rounded-xl bg-[#F6F8F7] border border-[#DCE3DF]">
          <span className="font-semibold text-[#121A16] block">Standard Kitchen / POS</span>
          <select
            value={settings.preset}
            onChange={(e) => {
              const preset = e.target.value as KdsChimeSelection;
              onUpdate({ preset });
              playKdsChime({ ...settings, preset }, { orderKind: 'standard', repeats: 1 });
            }}
            className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-white text-xs text-[#121A16]"
          >
            {renderChannelOptions()}
          </select>
        </div>

        <div className="space-y-2 p-3 rounded-xl bg-[#F6F8F7] border border-[#DCE3DF]">
          <label className="inline-flex items-center gap-2 font-semibold text-[#121A16] cursor-pointer">
            <input
              type="checkbox"
              checked={settings.alertTableQr}
              onChange={(e) => onUpdate({ alertTableQr: e.target.checked })}
              className="accent-[#047857]"
            />
            Table QR Orders
          </label>
          <select
            value={settings.tableQrPreset}
            onChange={(e) => {
              const tableQrPreset = e.target.value as KdsChimeSelection;
              onUpdate({ tableQrPreset });
              playKdsChime({ ...settings, tableQrPreset }, { orderKind: 'table_qr', repeats: 1 });
            }}
            className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-white text-xs text-[#121A16]"
          >
            {renderChannelOptions()}
          </select>
        </div>

        <div className="space-y-2 p-3 rounded-xl bg-[#F6F8F7] border border-[#DCE3DF]">
          <label className="inline-flex items-center gap-2 font-semibold text-[#121A16] cursor-pointer">
            <input
              type="checkbox"
              checked={settings.alertTakeaway}
              onChange={(e) => onUpdate({ alertTakeaway: e.target.checked })}
              className="accent-[#047857]"
            />
            Takeaway / Pickup
          </label>
          <select
            value={settings.takeawayPreset}
            onChange={(e) => {
              const takeawayPreset = e.target.value as KdsChimeSelection;
              onUpdate({ takeawayPreset });
              playKdsChime({ ...settings, takeawayPreset }, { orderKind: 'takeaway', repeats: 1 });
            }}
            className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-white text-xs text-[#121A16]"
          >
            {renderChannelOptions()}
          </select>
        </div>
      </div>

      {/* Extra Behavior Toggles */}
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-[#4B5B54]">
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={settings.overdueAlert}
            onChange={(e) => onUpdate({ overdueAlert: e.target.checked })}
            className="accent-[#047857]"
          />
          Alert once when ticket hits 14 min
        </label>
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={settings.barBrightShift}
            onChange={(e) => onUpdate({ barBrightShift: e.target.checked })}
            className="accent-[#047857]"
          />
          Higher pitch for Bar/BOT drink orders
        </label>
      </div>

      {/* Quick Test Strip */}
      <div className="flex flex-wrap gap-2 pt-3 border-t border-[#DCE3DF]">
        <button
          type="button"
          onClick={() => playKdsChime(settings, { orderKind: 'standard' })}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] cursor-pointer"
        >
          <Bell className="w-3.5 h-3.5" />
          Test Kitchen Chime
        </button>
        <button
          type="button"
          onClick={() => playKdsChime(settings, { orderKind: 'table_qr' })}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#047857] text-[#047857] bg-[#ECFDF5] text-xs font-semibold cursor-pointer"
        >
          <Volume2 className="w-3.5 h-3.5" />
          Test Table QR
        </button>
        <button
          type="button"
          onClick={() => playKdsChime(settings, { orderKind: 'takeaway' })}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#FDE68A] text-[#B45309] bg-[#FFFBEB] text-xs font-semibold cursor-pointer"
        >
          <Volume2 className="w-3.5 h-3.5" />
          Test Takeaway
        </button>
        <button
          type="button"
          onClick={() => playKdsChime(settings, { isBarOrder: true })}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#DCE3DF] text-[#121A16] bg-white text-xs font-semibold cursor-pointer"
        >
          <Volume2 className="w-3.5 h-3.5" />
          Test Bar Pitch
        </button>
        <button
          type="button"
          onClick={() => playKdsChime(settings, { isOverdue: true, repeats: 1 })}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#FECACA] text-[#B91C1C] bg-[#FEF2F2] text-xs font-semibold cursor-pointer"
        >
          <Clock className="w-3.5 h-3.5" />
          Test Overdue Alert
        </button>
      </div>
    </div>
  );
}
