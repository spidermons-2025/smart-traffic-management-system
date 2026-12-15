import { useEffect, useState } from 'react'
import { Bot, Send, Sparkles } from 'lucide-react'
import { googleServices } from '../../services/googleServices'
import { Badge } from '../ui/Badge'

/**
 * Optional server-side Gemini AI Traffic & Safety Assistant card.
 * Displays an honest unavailable notice when GEMINI_API_KEY is not configured.
 */
export function GeminiTrafficAssistantCard({ contextSummary = '' }) {
  const [geminiConfigured, setGeminiConfigured] = useState(null)
  const [prompt, setPrompt] = useState('')
  const [reply, setReply] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let active = true
    googleServices
      .getStatus()
      .then((res) => {
        if (active) setGeminiConfigured(Boolean(res?.configured?.geminiKey))
      })
      .catch(() => {
        if (active) setGeminiConfigured(false)
      })
    return () => {
      active = false
    }
  }, [])

  const handleAsk = async (e) => {
    e.preventDefault()
    if (!prompt.trim() || loading) return
    setLoading(true)
    setError('')
    setReply('')
    const res = await googleServices.askGeminiAssistant({
      prompt: prompt.trim(),
      context: contextSummary,
    })
    setLoading(false)
    if (!res.success) {
      setError(res.error || 'Gemini AI Assistant is currently unavailable.')
      return
    }
    setReply(res.reply || 'No response returned.')
  }

  return (
    <div className="rounded-xl border border-[#DDE5F0] bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bot className="w-4 h-4 text-[#182A46]" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-[#101B2D]">
            AI Traffic &amp; Safety Assistant (Optional)
          </h3>
        </div>
        <Badge variant={geminiConfigured ? 'emerald' : 'neutral'}>
          {geminiConfigured === null
            ? 'Checking...'
            : geminiConfigured
              ? 'Gemini AI Ready'
              : 'GEMINI_API_KEY Not Set'}
        </Badge>
      </div>

      {geminiConfigured === false ? (
        <p className="text-xs text-slate-500">
          Optional server-side Gemini AI summaries are disabled because{' '}
          <code>GEMINI_API_KEY</code> (Google AI Studio) is not configured on the server.
        </p>
      ) : (
        <form onSubmit={handleAsk} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask for an incident summary, traffic risk brief, or safety guidance..."
            className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
            disabled={loading}
          />
          <button
            type="submit"
            disabled={loading || prompt.trim().length < 3}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#101B2D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#182A46] disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            {loading ? 'Analyzing...' : 'Ask Assistant'}
          </button>
        </form>
      )}

      {error && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
          {error}
        </div>
      )}

      {reply && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800 whitespace-pre-wrap space-y-1">
          <div className="flex items-center gap-1 font-semibold text-[#182A46]">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            Assistant Summary
          </div>
          <p>{reply}</p>
        </div>
      )}
    </div>
  )
}
