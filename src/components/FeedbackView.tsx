import { useState } from 'react';
import { doc, serverTimestamp, setDoc } from '../firebase';
import { ArrowLeft, CheckCircle2, Star } from 'lucide-react';
import { db } from '../firebase';
import { useRestaurant } from '../context/RestaurantContext';
import type { AppView } from '../types';

interface FeedbackViewProps {
  orderNumber?: number;
  onNavigate: (view: AppView) => void;
}

function StarRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2 border-b border-[#DCE3DF] last:border-b-0">
      <span className="text-sm font-medium text-[#121A16]">{label}</span>
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => onChange(star)}
            aria-label={`${label} ${star} star`}
            className="p-1 cursor-pointer"
          >
            <Star
              className={`w-6 h-6 transition-colors ${
                star <= value ? 'fill-[#F59E0B] text-[#F59E0B]' : 'text-[#C3CEC8]'
              }`}
            />
          </button>
        ))}
      </div>
    </div>
  );
}

export function FeedbackView({ orderNumber, onNavigate }: FeedbackViewProps) {
  const { settings, notify } = useRestaurant();
  const [overall, setOverall] = useState(5);
  const [food, setFood] = useState(5);
  const [service, setService] = useState(5);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const id = `FB_${Date.now()}_${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    const localRecord = {
      id,
      orderNumber,
      guestName: guestName.trim() || undefined,
      guestPhone: guestPhone.trim() || undefined,
      ratingOverall: overall,
      ratingFood: food,
      ratingService: service,
      comment: comment.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    try {
      const payload: Record<string, unknown> = {
        ratingOverall: overall,
        ratingFood: food,
        ratingService: service,
        createdAt: serverTimestamp(),
      };
      if (orderNumber && Number.isFinite(orderNumber)) payload.orderNumber = Math.round(orderNumber);
      if (guestName.trim()) payload.guestName = guestName.trim().slice(0, 80);
      if (guestPhone.trim()) payload.guestPhone = guestPhone.trim().slice(0, 32);
      if (comment.trim()) payload.comment = comment.trim().slice(0, 400);
      await setDoc(doc(db, 'feedback', id), payload);
    } catch {
      try {
        const existing = JSON.parse(localStorage.getItem('greenleaf_feedback_local') || '[]');
        localStorage.setItem('greenleaf_feedback_local', JSON.stringify([localRecord, ...(Array.isArray(existing) ? existing : [])]));
      } catch {
        // ignore storage quota errors
      }
    } finally {
      setSubmitting(false);
      setSubmitted(true);
      notify('धन्यवाद! Thank you for your feedback.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F7] text-[#121A16] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#DCE3DF] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#047857]">
              Guest Feedback · सुझाव
            </p>
            <h1 className="font-display text-2xl font-bold text-[#121A16]">{settings.restaurantName}</h1>
            {orderNumber ? (
              <p className="text-xs font-mono text-[#6D7D76] mt-0.5">Bill / Order #{orderNumber}</p>
            ) : null}
          </div>
          <button
            onClick={() => onNavigate('storefront')}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#4B5B54] hover:text-[#121A16] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Menu
          </button>
        </div>

        {submitted ? (
          <div className="py-6 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center text-[#047857]">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-xl font-bold text-[#121A16]">धन्यवाद! Thank You</h2>
              <p className="text-sm text-[#4B5B54]">
                Your rating helps us serve better every day at {settings.restaurantName}.
              </p>
            </div>
            <button
              onClick={() => onNavigate('storefront')}
              className="w-full h-11 rounded-lg bg-[#047857] text-white text-sm font-semibold hover:bg-[#065F46] cursor-pointer"
            >
              Browse Our Menu
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
            <div className="bg-[#F6F8F7] border border-[#DCE3DF] rounded-xl px-4 py-2">
              <StarRow label="Overall Experience" value={overall} onChange={setOverall} />
              <StarRow label="Food & Taste" value={food} onChange={setFood} />
              <StarRow label="Service & Speed" value={service} onChange={setService} />
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Comments or Suggestions (optional)</label>
                <textarea
                  rows={3}
                  maxLength={400}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="What did you love or what can we improve?"
                  className="w-full p-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] text-sm focus:bg-white focus:border-[#047857] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Your Name</label>
                  <input
                    type="text"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Optional"
                    className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Phone</label>
                  <input
                    type="tel"
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="Optional"
                    className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] text-sm"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-lg bg-[#047857] text-white text-sm font-semibold hover:bg-[#065F46] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Submitting...' : 'Submit Feedback'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
