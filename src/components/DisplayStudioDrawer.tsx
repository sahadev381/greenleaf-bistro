import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Film,
  HardDrive,
  Music,
  Play,
  Plus,
  Sparkles,
  Tag,
  Trash2,
  Tv,
  Upload,
  Volume2,
  VolumeX,
  X,
  Youtube,
} from 'lucide-react';
import { STOREFRONT_GALLERY } from '../data/starterWorkbook';
import {
  type AmbientMood,
  broadcastDisplayMessage,
  deleteOfflineMediaBlob,
  type DisplayConfig,
  type DisplayTheme,
  formatBytes,
  type OfflineMediaMeta,
  parseYouTubeUrl,
  type PromoOfferSlide,
  putOfflineMediaBlob,
  type YouTubeItem,
} from '../utils/displayStore';

interface DisplayStudioDrawerProps {
  config: DisplayConfig;
  onUpdate: (next: DisplayConfig) => void;
  onClose: () => void;
  onJumpVideo?: (source: 'youtube' | 'offline', id: string) => void;
  onJumpAudio?: (id: string) => void;
  onOpenKiosk: () => void;
  isStaffAuthorized?: boolean;
  hostPairCode?: string;
  onGeneratePairCode?: () => void;
  onRevokePairCode?: () => void;
  notify: (msg: string, tone?: 'emerald' | 'amber' | 'crimson') => void;
}

type StudioTab = 'video' | 'audio' | 'offers' | 'display';

export function DisplayStudioDrawer({
  config,
  onUpdate,
  onClose,
  onJumpVideo,
  onJumpAudio,
  onOpenKiosk,
  isStaffAuthorized,
  hostPairCode,
  onGeneratePairCode,
  onRevokePairCode,
  notify,
}: DisplayStudioDrawerProps) {
  const [tab, setTab] = useState<StudioTab>('video');

  // YouTube add form
  const [ytUrl, setYtUrl] = useState('');
  const [ytTitle, setYtTitle] = useState('');

  // Upload status
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);

  // New / Edit offer form
  const [offerTitle, setOfferTitle] = useState('');
  const [offerTitleNp, setOfferTitleNp] = useState('');
  const [offerSubtitle, setOfferSubtitle] = useState('');
  const [offerPrice, setOfferPrice] = useState('NPR ');
  const [offerCoupon, setOfferCoupon] = useState('');
  const [offerImg, setOfferImg] = useState(STOREFRONT_GALLERY[18]?.url || STOREFRONT_GALLERY[0].url);
  const [offerDuration, setOfferDuration] = useState(10);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const totalOfflineBytes =
    config.offlineVideos.reduce((s, v) => s + v.sizeBytes, 0) +
    config.offlineAudio.reduce((s, a) => s + a.sizeBytes, 0);

  const handleAddYoutube = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseYouTubeUrl(ytUrl);
    if (!parsed.valid) {
      notify('Enter a valid YouTube video, Shorts, or playlist URL.', 'crimson');
      return;
    }
    const item: YouTubeItem = {
      id: `yt-${Date.now()}`,
      title: ytTitle.trim() || (parsed.playlistId && !parsed.videoId ? 'YouTube Playlist' : `YouTube Video (${parsed.videoId})`),
      url: ytUrl.trim(),
      videoId: parsed.videoId,
      playlistId: parsed.playlistId,
      active: true,
    };
    onUpdate({ ...config, youtubeItems: [...config.youtubeItems, item] });
    setYtUrl('');
    setYtTitle('');
    notify('YouTube item added to display playlist.');
  };

  const moveYoutube = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= config.youtubeItems.length) return;
    const copy = [...config.youtubeItems];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    onUpdate({ ...config, youtubeItems: copy });
  };

  const handleUploadMedia = async (files: FileList | null, kind: 'video' | 'audio') => {
    if (!files || files.length === 0) return;
    if (kind === 'video') setUploadingVideo(true);
    else setUploadingAudio(true);

    try {
      const added: OfflineMediaMeta[] = [];
      for (const file of Array.from(files)) {
        const id = `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        await putOfflineMediaBlob(id, file);
        added.push({
          id,
          kind,
          title: file.name.replace(/\.[^.]+$/, ''),
          fileName: file.name,
          mimeType: file.type || (kind === 'video' ? 'video/mp4' : 'audio/mpeg'),
          sizeBytes: file.size,
          addedAt: new Date().toISOString(),
          active: true,
        });
      }

      if (kind === 'video') {
        onUpdate({ ...config, offlineVideos: [...config.offlineVideos, ...added] });
        notify(`Saved ${added.length} offline video${added.length > 1 ? 's' : ''} to device storage.`);
      } else {
        onUpdate({
          ...config,
          musicSource: 'offline',
          offlineAudio: [...config.offlineAudio, ...added],
        });
        notify(`Saved ${added.length} offline audio track${added.length > 1 ? 's' : ''} to device storage.`);
      }
      broadcastDisplayMessage({ type: 'media_changed', kind });
    } catch {
      notify('Could not save media file offline. Storage may be full.', 'crimson');
    } finally {
      if (kind === 'video') {
        setUploadingVideo(false);
        if (videoInputRef.current) videoInputRef.current.value = '';
      } else {
        setUploadingAudio(false);
        if (audioInputRef.current) audioInputRef.current.value = '';
      }
    }
  };

  const handleRemoveOffline = async (meta: OfflineMediaMeta) => {
    try {
      await deleteOfflineMediaBlob(meta.id);
    } catch {
      // Continue cleaning metadata even if blob is missing
    }
    if (meta.kind === 'video') {
      onUpdate({ ...config, offlineVideos: config.offlineVideos.filter((v) => v.id !== meta.id) });
    } else {
      onUpdate({ ...config, offlineAudio: config.offlineAudio.filter((a) => a.id !== meta.id) });
    }
    broadcastDisplayMessage({ type: 'media_changed', kind: meta.kind });
    notify(`Removed "${meta.title}".`);
  };

  const handleAddOffer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerTitle.trim()) {
      notify('Offer headline is required.', 'amber');
      return;
    }
    const nextSlide: PromoOfferSlide = {
      id: `offer-${Date.now()}`,
      title: offerTitle.trim(),
      titleNp: offerTitleNp.trim(),
      subtitle: offerSubtitle.trim(),
      priceTag: offerPrice.trim(),
      couponCode: offerCoupon.trim().toUpperCase() || undefined,
      imageUrl: offerImg,
      durationSec: Math.max(4, Math.min(60, Number(offerDuration) || 10)),
      active: true,
    };
    onUpdate({ ...config, offers: [...config.offers, nextSlide] });
    setOfferTitle('');
    setOfferTitleNp('');
    setOfferSubtitle('');
    setOfferPrice('NPR ');
    setOfferCoupon('');
    notify('Offer slide added to rotation.');
  };

  const copyShareUrl = (mode: 'display' | 'kiosk') => {
    const base = window.location.origin + window.location.pathname;
    const link = `${base}?mode=${mode}`;
    void navigator.clipboard?.writeText(link);
    setCopiedKey(mode);
    notify(`Copied ${mode === 'display' ? 'TV Display' : 'Kiosk'} URL.`);
    window.setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <div className="fixed inset-0 z-[70] flex justify-end bg-black/55 backdrop-blur-[2px]">
      <div className="w-full max-w-xl bg-white text-[#121A16] h-full flex flex-col border-l border-[#DCE3DF] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#DCE3DF] flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="font-display text-lg font-bold leading-tight">Display &amp; Kiosk Studio</h2>
            <p className="text-xs text-[#6D7D76]">
              YouTube, offline video/audio, offers, order status &amp; kiosk controls
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close studio drawer"
            className="w-9 h-9 rounded-lg border border-[#DCE3DF] flex items-center justify-center text-[#4B5B54] hover:bg-[#F6F8F7] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="px-6 pt-3 pb-3 border-b border-[#DCE3DF] bg-[#F6F8F7] shrink-0">
          <div className="grid grid-cols-4 gap-1 p-1 bg-[#E7ECE9] rounded-lg">
            {[
              { id: 'video' as const, label: 'Video', icon: Film },
              { id: 'audio' as const, label: 'Music', icon: Music },
              { id: 'offers' as const, label: 'Offers', icon: Tag },
              { id: 'display' as const, label: 'TV & Kiosk', icon: Tv },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active ? 'bg-white text-[#047857] shadow-sm' : 'text-[#4B5B54] hover:text-[#121A16]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {tab === 'video' && (
            <div className="space-y-6">
              {/* Source mode */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#121A16]">Playback Source Mode</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'mixed' as const, label: 'YouTube + Offline' },
                    { id: 'youtube' as const, label: 'YouTube Only' },
                    { id: 'offline' as const, label: 'Offline Only' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdate({ ...config, videoSource: opt.id })}
                      className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        config.videoSource === opt.id
                          ? 'bg-[#ECFDF5] border-[#047857] text-[#047857]'
                          : 'bg-white border-[#DCE3DF] text-[#4B5B54] hover:bg-[#F6F8F7]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => onUpdate({ ...config, videoMuted: !config.videoMuted })}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#DCE3DF] text-xs font-medium text-[#121A16] hover:bg-[#F6F8F7] cursor-pointer"
                  >
                    {config.videoMuted ? <VolumeX className="w-3.5 h-3.5 text-[#B45309]" /> : <Volume2 className="w-3.5 h-3.5 text-[#047857]" />}
                    {config.videoMuted ? 'Video Audio Muted' : 'Video Audio On'}
                  </button>
                  <div className="flex items-center gap-2 w-44">
                    <span className="text-[11px] text-[#6D7D76] shrink-0">Vol</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={config.videoVolume}
                      onChange={(e) => onUpdate({ ...config, videoVolume: Number(e.target.value) })}
                      className="flex-1 accent-[#047857]"
                    />
                  </div>
                </div>
              </div>

              {/* YouTube Form */}
              <form onSubmit={handleAddYoutube} className="p-4 rounded-xl border border-[#DCE3DF] bg-[#F6F8F7] space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#121A16]">
                  <Youtube className="w-4 h-4 text-[#B91C1C]" />
                  Add YouTube Video, Shorts, or Playlist
                </div>
                <input
                  type="text"
                  value={ytUrl}
                  onChange={(e) => setYtUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... or playlist URL"
                  className="w-full h-10 px-3 rounded-lg bg-white border border-[#DCE3DF] text-xs focus:outline-none focus:border-[#047857]"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={ytTitle}
                    onChange={(e) => setYtTitle(e.target.value)}
                    placeholder="Title (e.g. Cafe Promo Reel)"
                    className="flex-1 h-10 px-3 rounded-lg bg-white border border-[#DCE3DF] text-xs focus:outline-none focus:border-[#047857]"
                  />
                  <button
                    type="submit"
                    className="px-4 h-10 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>
              </form>

              {/* YouTube List */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#4B5B54]">YouTube Queue ({config.youtubeItems.length})</p>
                {config.youtubeItems.length === 0 ? (
                  <p className="text-xs text-[#6D7D76] py-3">No YouTube links yet.</p>
                ) : (
                  <div className="border border-[#DCE3DF] rounded-xl divide-y divide-[#DCE3DF]">
                    {config.youtubeItems.map((item, idx) => (
                      <div key={item.id} className="p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-[#121A16] truncate">{item.title}</p>
                          <p className="text-[11px] font-mono text-[#6D7D76] truncate">
                            {item.videoId ? `ID: ${item.videoId}` : `Playlist: ${item.playlistId}`}
                            {!item.active ? ' · Hidden' : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {onJumpVideo && (
                            <button
                              type="button"
                              onClick={() => onJumpVideo('youtube', item.id)}
                              title="Play now"
                              className="p-1.5 rounded-md hover:bg-[#ECFDF5] text-[#047857] cursor-pointer"
                            >
                              <Play className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => moveYoutube(idx, -1)}
                            disabled={idx === 0}
                            className="p-1.5 rounded-md hover:bg-[#F6F8F7] text-[#4B5B54] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveYoutube(idx, 1)}
                            disabled={idx === config.youtubeItems.length - 1}
                            className="p-1.5 rounded-md hover:bg-[#F6F8F7] text-[#4B5B54] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdate({
                                ...config,
                                youtubeItems: config.youtubeItems.map((y) =>
                                  y.id === item.id ? { ...y, active: !y.active } : y
                                ),
                              })
                            }
                            className="px-2 py-1 rounded text-[11px] font-medium border border-[#DCE3DF] hover:bg-[#F6F8F7] cursor-pointer"
                          >
                            {item.active ? 'On' : 'Off'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdate({
                                ...config,
                                youtubeItems: config.youtubeItems.filter((y) => y.id !== item.id),
                              })
                            }
                            className="p-1.5 rounded-md hover:bg-[#FEF2F2] text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Offline Video Upload */}
              <div className="space-y-3 pt-2 border-t border-[#DCE3DF]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#121A16]">Offline Local Videos (MP4 / WebM)</p>
                    <p className="text-[11px] text-[#6D7D76]">
                      Stored in IndexedDB on this TV/browser for zero-internet looping.
                    </p>
                  </div>
                  <input
                    ref={videoInputRef}
                    type="file"
                    accept="video/*"
                    multiple
                    className="hidden"
                    onChange={(e) => void handleUploadMedia(e.target.files, 'video')}
                  />
                  <button
                    type="button"
                    disabled={uploadingVideo}
                    onClick={() => videoInputRef.current?.click()}
                    className="px-3 py-2 rounded-lg border border-[#047857] text-[#047857] text-xs font-semibold hover:bg-[#ECFDF5] inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingVideo ? 'Saving...' : 'Upload Video'}
                  </button>
                </div>

                {config.offlineVideos.length === 0 ? (
                  <p className="text-xs text-[#6D7D76] py-3">
                    No offline videos uploaded yet. Add MP4/WebM promos for offline playback.
                  </p>
                ) : (
                  <div className="border border-[#DCE3DF] rounded-xl divide-y divide-[#DCE3DF]">
                    {config.offlineVideos.map((vid) => (
                      <div key={vid.id} className="p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-[#121A16] truncate">{vid.title}</p>
                          <p className="text-[11px] font-mono text-[#6D7D76]">
                            {formatBytes(vid.sizeBytes)} · Offline Ready
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {onJumpVideo && (
                            <button
                              type="button"
                              onClick={() => onJumpVideo('offline', vid.id)}
                              className="p-1.5 rounded-md hover:bg-[#ECFDF5] text-[#047857] cursor-pointer"
                            >
                              <Play className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleRemoveOffline(vid)}
                            className="p-1.5 rounded-md hover:bg-[#FEF2F2] text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-2 text-[11px] text-[#6D7D76]">
                  <HardDrive className="w-3.5 h-3.5" />
                  <span>Total offline media stored on this device: {formatBytes(totalOfflineBytes)}</span>
                </div>
              </div>
            </div>
          )}

          {tab === 'audio' && (
            <div className="space-y-6">
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#121A16]">Background Music Source</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'ambient' as const, label: 'Ambient Synth' },
                    { id: 'offline' as const, label: 'Offline MP3s' },
                    { id: 'off' as const, label: 'Off' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdate({ ...config, musicSource: opt.id })}
                      className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        config.musicSource === opt.id
                          ? 'bg-[#ECFDF5] border-[#047857] text-[#047857]'
                          : 'bg-white border-[#DCE3DF] text-[#4B5B54] hover:bg-[#F6F8F7]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-[#121A16]">Music Volume</span>
                  <span className="font-mono text-[#047857] tabular-nums">
                    {Math.round(config.musicVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={config.musicVolume}
                  onChange={(e) => onUpdate({ ...config, musicVolume: Number(e.target.value) })}
                  className="w-full accent-[#047857]"
                />
              </div>

              {/* Ambient Moods */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#121A16]">
                  Built-In Offline Cafe Ambience
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {(
                    [
                      { id: 'himalayan', title: 'Himalayan Singing Bowls', desc: 'Warm meditative harmonic tones for dining serenity' },
                      { id: 'lofi', title: 'Lo-Fi Rhodes Lounge', desc: 'Soft electric piano chord progressions' },
                      { id: 'acoustic', title: 'Warm Morning Acoustic', desc: 'Bright mellow arpeggiated cafe chords' },
                    ] as Array<{ id: AmbientMood; title: string; desc: string }>
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onUpdate({ ...config, musicSource: 'ambient', ambientMood: m.id })}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        config.musicSource === 'ambient' && config.ambientMood === m.id
                          ? 'bg-[#ECFDF5] border-[#047857]'
                          : 'bg-white border-[#DCE3DF] hover:bg-[#F6F8F7]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#121A16]">{m.title}</span>
                        <Sparkles className="w-3.5 h-3.5 text-[#047857]" />
                      </div>
                      <p className="text-[11px] text-[#6D7D76] mt-0.5">{m.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Offline MP3 / Audio Upload */}
              <div className="space-y-3 pt-3 border-t border-[#DCE3DF]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#121A16]">Offline Audio / Music Tracks (MP3, WAV, M4A)</p>
                    <p className="text-[11px] text-[#6D7D76]">Plays continuously offline in this browser.</p>
                  </div>
                  <input
                    ref={audioInputRef}
                    type="file"
                    accept="audio/*"
                    multiple
                    className="hidden"
                    onChange={(e) => void handleUploadMedia(e.target.files, 'audio')}
                  />
                  <button
                    type="button"
                    disabled={uploadingAudio}
                    onClick={() => audioInputRef.current?.click()}
                    className="px-3 py-2 rounded-lg border border-[#047857] text-[#047857] text-xs font-semibold hover:bg-[#ECFDF5] inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingAudio ? 'Saving...' : 'Upload Music'}
                  </button>
                </div>

                <div className="flex items-center gap-4 text-xs">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.musicLoop}
                      onChange={(e) => onUpdate({ ...config, musicLoop: e.target.checked })}
                      className="accent-[#047857]"
                    />
                    Loop playlist
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.musicShuffle}
                      onChange={(e) => onUpdate({ ...config, musicShuffle: e.target.checked })}
                      className="accent-[#047857]"
                    />
                    Shuffle tracks
                  </label>
                </div>

                {config.offlineAudio.length === 0 ? (
                  <p className="text-xs text-[#6D7D76] py-3">
                    No audio tracks uploaded yet. Upload MP3/WAV files or use Built-In Ambient Synth above.
                  </p>
                ) : (
                  <div className="border border-[#DCE3DF] rounded-xl divide-y divide-[#DCE3DF]">
                    {config.offlineAudio.map((trk) => (
                      <div key={trk.id} className="p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-[#121A16] truncate">{trk.title}</p>
                          <p className="text-[11px] font-mono text-[#6D7D76]">{formatBytes(trk.sizeBytes)}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {onJumpAudio && (
                            <button
                              type="button"
                              onClick={() => onJumpAudio(trk.id)}
                              className="p-1.5 rounded-md hover:bg-[#ECFDF5] text-[#047857] cursor-pointer"
                            >
                              <Play className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleRemoveOffline(trk)}
                            className="p-1.5 rounded-md hover:bg-[#FEF2F2] text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'offers' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#121A16] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.autoIncludeCoupons}
                    onChange={(e) => onUpdate({ ...config, autoIncludeCoupons: e.target.checked })}
                    className="accent-[#047857]"
                  />
                  Auto-include active Firestore coupon codes
                </label>
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-[#6D7D76]">Rotate</span>
                  <input
                    type="number"
                    min={4}
                    max={60}
                    value={config.offerRotationSec}
                    onChange={(e) =>
                      onUpdate({
                        ...config,
                        offerRotationSec: Math.max(4, Math.min(60, Number(e.target.value) || 10)),
                      })
                    }
                    className="w-14 h-8 px-2 rounded-lg border border-[#DCE3DF] text-center font-mono text-xs"
                  />
                  <span className="text-[#6D7D76]">sec</span>
                </div>
              </div>

              {/* Add Offer Form */}
              <form onSubmit={handleAddOffer} className="p-4 rounded-xl border border-[#DCE3DF] bg-[#F6F8F7] space-y-3">
                <p className="text-xs font-semibold text-[#121A16]">Add Offer / Promotion Slide</p>
                <div className="grid sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={offerTitle}
                    onChange={(e) => setOfferTitle(e.target.value)}
                    placeholder="Headline (English)"
                    className="h-9 px-3 rounded-lg bg-white border border-[#DCE3DF] text-xs"
                  />
                  <input
                    type="text"
                    value={offerTitleNp}
                    onChange={(e) => setOfferTitleNp(e.target.value)}
                    placeholder="नेपाली शीर्षक (Optional)"
                    className="h-9 px-3 rounded-lg bg-white border border-[#DCE3DF] text-xs"
                  />
                </div>
                <input
                  type="text"
                  value={offerSubtitle}
                  onChange={(e) => setOfferSubtitle(e.target.value)}
                  placeholder="Short description / offer details"
                  className="w-full h-9 px-3 rounded-lg bg-white border border-[#DCE3DF] text-xs"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={offerPrice}
                    onChange={(e) => setOfferPrice(e.target.value)}
                    placeholder="NPR 390 / 20% OFF"
                    className="h-9 px-3 rounded-lg bg-white border border-[#DCE3DF] text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={offerCoupon}
                    onChange={(e) => setOfferCoupon(e.target.value)}
                    placeholder="Coupon (optional)"
                    className="h-9 px-3 rounded-lg bg-white border border-[#DCE3DF] text-xs font-mono uppercase"
                  />
                  <input
                    type="number"
                    min={4}
                    max={60}
                    value={offerDuration}
                    onChange={(e) => setOfferDuration(Number(e.target.value) || 10)}
                    placeholder="Seconds"
                    className="h-9 px-3 rounded-lg bg-white border border-[#DCE3DF] text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-[#4B5B54]">Photo</label>
                  <select
                    value={offerImg}
                    onChange={(e) => setOfferImg(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-white border border-[#DCE3DF] text-xs"
                  >
                    {STOREFRONT_GALLERY.map((g) => (
                      <option key={g.url} value={g.url}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full h-9 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Promotion Slide
                </button>
              </form>

              {/* Current Offer Slides */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#4B5B54]">Configured Slides ({config.offers.length})</p>
                <div className="space-y-2">
                  {config.offers.map((slide) => (
                    <div key={slide.id} className="p-3 rounded-xl border border-[#DCE3DF] flex items-center gap-3">
                      <img
                        src={slide.imageUrl}
                        alt={slide.title}
                        referrerPolicy="no-referrer"
                        className="w-16 h-12 rounded-lg object-cover bg-[#EFF4F1] shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#121A16] truncate">{slide.title}</p>
                        <p className="text-[11px] text-[#6D7D76] truncate">
                          {slide.priceTag}
                          {slide.couponCode ? ` · Code ${slide.couponCode}` : ''}
                          {!slide.active ? ' · Hidden' : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdate({
                            ...config,
                            offers: config.offers.map((o) =>
                              o.id === slide.id ? { ...o, active: !o.active } : o
                            ),
                          })
                        }
                        className="px-2 py-1 rounded text-[11px] font-medium border border-[#DCE3DF] hover:bg-[#F6F8F7] cursor-pointer"
                      >
                        {slide.active ? 'On' : 'Off'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdate({
                            ...config,
                            offers: config.offers.filter((o) => o.id !== slide.id),
                          })
                        }
                        className="p-1.5 rounded-md hover:bg-[#FEF2F2] text-[#B91C1C] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'display' && (
            <div className="space-y-6">
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#121A16]">TV Appearance Theme</label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'dark_tv', label: 'Dark Signage TV' },
                      { id: 'light_bistro', label: 'Light Bistro Board' },
                    ] as Array<{ id: DisplayTheme; label: string }>
                  ).map((tOpt) => (
                    <button
                      key={tOpt.id}
                      type="button"
                      onClick={() => onUpdate({ ...config, theme: tOpt.id })}
                      className={`py-2.5 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                        config.theme === tOpt.id
                          ? 'bg-[#ECFDF5] border-[#047857] text-[#047857]'
                          : 'bg-white border-[#DCE3DF] text-[#4B5B54]'
                      }`}
                    >
                      {tOpt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <label className="flex items-center justify-between text-xs font-medium cursor-pointer">
                  <span>Show live clock &amp; Nepali BS date</span>
                  <input
                    type="checkbox"
                    checked={config.showClock}
                    onChange={(e) => onUpdate({ ...config, showClock: e.target.checked })}
                    className="accent-[#047857]"
                  />
                </label>
                <label className="flex items-center justify-between text-xs font-medium cursor-pointer">
                  <span>Show bottom announcement ticker</span>
                  <input
                    type="checkbox"
                    checked={config.showTicker}
                    onChange={(e) => onUpdate({ ...config, showTicker: e.target.checked })}
                    className="accent-[#047857]"
                  />
                </label>
                <label className="flex items-center justify-between text-xs font-medium cursor-pointer">
                  <span>Show scan-to-order QR code card</span>
                  <input
                    type="checkbox"
                    checked={config.showQrCard}
                    onChange={(e) => onUpdate({ ...config, showQrCard: e.target.checked })}
                    className="accent-[#047857]"
                  />
                </label>
                <label className="flex items-center justify-between text-xs font-medium cursor-pointer">
                  <span>Voice &amp; chime announcement on Order Ready</span>
                  <input
                    type="checkbox"
                    checked={config.announceReadyVoice}
                    onChange={(e) => onUpdate({ ...config, announceReadyVoice: e.target.checked })}
                    className="accent-[#047857]"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#121A16]">Bottom Ticker Text (EN / NE)</label>
                <textarea
                  rows={3}
                  value={config.tickerText}
                  onChange={(e) => onUpdate({ ...config, tickerText: e.target.value })}
                  className="w-full p-3 rounded-lg border border-[#DCE3DF] text-xs focus:outline-none focus:border-[#047857]"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#121A16]">TV QR Target</label>
                  <select
                    value={config.qrTarget}
                    onChange={(e) =>
                      onUpdate({ ...config, qrTarget: e.target.value as DisplayConfig['qrTarget'] })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] text-xs bg-white"
                  >
                    <option value="storefront">Online Storefront Menu</option>
                    <option value="kiosk">Self-Order Kiosk</option>
                    <option value="table_4">Quick Table 4 QR</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#121A16]">Kiosk Auto-Return Idle</label>
                  <select
                    value={config.kioskIdleSec}
                    onChange={(e) => onUpdate({ ...config, kioskIdleSec: Number(e.target.value) })}
                    className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] text-xs bg-white"
                  >
                    <option value={30}>After 30 seconds</option>
                    <option value={60}>After 60 seconds</option>
                    <option value={90}>After 90 seconds</option>
                    <option value={120}>After 2 minutes</option>
                    <option value={0}>Never (Stay on Kiosk)</option>
                  </select>
                </div>
              </div>

              {/* Standalone Smart TV 6-Digit Pairing */}
              {isStaffAuthorized && (
                <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[#064E3B]">
                        Smart TV 6-Digit Pairing Code (Cloud Sync)
                      </p>
                      <p className="text-[11px] text-[#047857]">
                        Open <span className="font-mono">/?mode=display</span> on any Smart TV and enter this code to stream live order tokens (PII-free).
                      </p>
                    </div>
                  </div>
                  {hostPairCode ? (
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <span className="px-4 py-2 rounded-lg bg-white border border-[#047857] font-mono text-xl font-bold tracking-[0.22em] text-[#064E3B] tabular-nums">
                        {hostPairCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const url = `${window.location.origin}${window.location.pathname}?mode=display&pair=${hostPairCode}`;
                          navigator.clipboard?.writeText(url).catch(() => {});
                          setCopiedKey('pair');
                          setTimeout(() => setCopiedKey(null), 2000);
                          notify('Copied paired TV link.');
                        }}
                        className="px-3 py-2 rounded-lg bg-white border border-[#A7F3D0] text-xs font-semibold text-[#064E3B] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedKey === 'pair' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        Copy Paired TV URL
                      </button>
                      <button
                        type="button"
                        onClick={() => onGeneratePairCode?.()}
                        className="px-3 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold cursor-pointer"
                      >
                        New Code
                      </button>
                      <button
                        type="button"
                        onClick={() => onRevokePairCode?.()}
                        className="px-3 py-2 rounded-lg border border-[#FECACA] bg-white text-[#B91C1C] text-xs font-semibold cursor-pointer"
                      >
                        Disconnect TV
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onGeneratePairCode?.()}
                      className="px-4 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] cursor-pointer"
                    >
                      Generate 6-Digit TV Pairing Code
                    </button>
                  )}
                </div>
              )}

              {/* Shareable TV / Kiosk Links */}
              <div className="p-4 rounded-xl bg-[#F6F8F7] border border-[#DCE3DF] space-y-2.5">
                <p className="text-xs font-semibold text-[#121A16]">Dedicated Screen Launch Links</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => copyShareUrl('display')}
                    className="px-3 py-2 rounded-lg bg-white border border-[#DCE3DF] text-xs font-medium text-[#121A16] hover:bg-[#ECFDF5] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedKey === 'display' ? <Check className="w-3.5 h-3.5 text-[#047857]" /> : <Copy className="w-3.5 h-3.5" />}
                    Copy TV Display Link
                  </button>
                  <button
                    type="button"
                    onClick={() => copyShareUrl('kiosk')}
                    className="px-3 py-2 rounded-lg bg-white border border-[#DCE3DF] text-xs font-medium text-[#121A16] hover:bg-[#ECFDF5] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedKey === 'kiosk' ? <Check className="w-3.5 h-3.5 text-[#047857]" /> : <Copy className="w-3.5 h-3.5" />}
                    Copy Kiosk Link
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenKiosk();
                    }}
                    className="px-3 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] cursor-pointer"
                  >
                    Launch Kiosk Mode
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
