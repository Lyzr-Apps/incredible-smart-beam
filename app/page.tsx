'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { uploadAndTrainDocument, getDocuments, deleteDocuments, crawlWebsite, validateFile, SUPPORTED_FILE_TYPES } from '@/lib/ragKnowledgeBase'
import type { RAGDocument } from '@/lib/ragKnowledgeBase'
import { Loader2, X, Send, Search, Menu, Plus, Trash2, Upload, FileText, AlertCircle, ExternalLink, ChevronDown, Check, Info } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Input } from '@/components/ui/input'

// ── Constants ──────────────────────────────────────────────────────────
const AGENT_ID = '698b6c174e6229bc79a7998d'
const AGENT_NAME = 'Customer Service Agent'
const RAG_ID = '698b6c05bc05ca46d0932751'

// ── Theme ──────────────────────────────────────────────────────────────
const THEME_VARS = {
  '--background': '160 35% 96%',
  '--foreground': '160 35% 8%',
  '--card': '160 30% 99%',
  '--card-foreground': '160 35% 8%',
  '--popover': '160 30% 99%',
  '--popover-foreground': '160 35% 8%',
  '--primary': '160 85% 35%',
  '--primary-foreground': '0 0% 100%',
  '--secondary': '160 30% 93%',
  '--secondary-foreground': '160 35% 12%',
  '--accent': '45 95% 50%',
  '--accent-foreground': '160 35% 8%',
  '--muted': '160 25% 90%',
  '--muted-foreground': '160 25% 40%',
  '--destructive': '0 84% 60%',
  '--destructive-foreground': '0 0% 100%',
  '--border': '160 28% 88%',
  '--input': '160 25% 85%',
  '--ring': '160 85% 35%',
  '--radius': '0.875rem',
} as React.CSSProperties

// ── Interfaces ─────────────────────────────────────────────────────────
interface AgentResponseData {
  answer?: string
  category?: string
  confidence?: string
  needs_escalation?: boolean
  escalation_reason?: string
  follow_up_suggestion?: string
}

interface ChatMessage {
  id: string
  role: 'user' | 'agent' | 'system'
  text: string
  timestamp: string
  data?: AgentResponseData
  isError?: boolean
}

interface ConversationSession {
  id: string
  sessionId: string
  title: string
  preview: string
  createdAt: string
  messages: ChatMessage[]
}

// ── Quick Reply Chips ──────────────────────────────────────────────────
const QUICK_REPLIES = [
  { label: 'Business Hours', message: 'What are your business hours?' },
  { label: 'Return Policy', message: 'What is your return policy?' },
  { label: 'Account Help', message: 'I need help with my account' },
  { label: 'Contact Support', message: 'How can I contact customer support?' },
]

// ── Sample Data ────────────────────────────────────────────────────────
const SAMPLE_MESSAGES: ChatMessage[] = [
  {
    id: 'sample-1',
    role: 'agent',
    text: 'Welcome to Customer Support! How can I help you today?',
    timestamp: '10:00 AM',
  },
  {
    id: 'sample-2',
    role: 'user',
    text: 'What are your business hours?',
    timestamp: '10:01 AM',
  },
  {
    id: 'sample-3',
    role: 'agent',
    text: "I'm sorry, I couldn't find information about our business hours in the available knowledge base. Please contact our support team directly for the most accurate details.",
    timestamp: '10:01 AM',
    data: {
      answer: "I'm sorry, I couldn't find information about our business hours in the available knowledge base. Please contact our support team directly for the most accurate details.",
      category: 'Business Hours',
      confidence: 'low',
      needs_escalation: true,
      escalation_reason: 'Business hours information is not present in the knowledge base.',
      follow_up_suggestion: 'Would you like assistance connecting with our support team for this information?',
    },
  },
  {
    id: 'sample-4',
    role: 'user',
    text: 'I need help with my account',
    timestamp: '10:03 AM',
  },
  {
    id: 'sample-5',
    role: 'agent',
    text: 'For assistance with your account, please contact our support team directly, as we are unable to address account-specific questions here for security reasons.',
    timestamp: '10:03 AM',
    data: {
      answer: 'For assistance with your account, please contact our support team directly, as we are unable to address account-specific questions here for security reasons.',
      category: 'Account',
      confidence: 'high',
      needs_escalation: false,
      escalation_reason: '',
      follow_up_suggestion: 'Is there anything else I can help you with today?',
    },
  },
]

// ── Utilities ──────────────────────────────────────────────────────────
function generateId(): string {
  return 'id_' + Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join('')
}

function generateSessionId(): string {
  return 'session_' + Array.from({ length: 24 }, () => Math.floor(Math.random() * 16).toString(16)).join('')
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

function renderMarkdown(text: string): React.ReactNode[] {
  const lines = text.split('\n')
  return lines.map((line, i) => {
    let processed: React.ReactNode = line

    if (line.startsWith('### ')) {
      processed = <span key={i} className="font-semibold text-sm block mt-2 mb-1">{line.slice(4)}</span>
      return <span key={i}>{processed}{i < lines.length - 1 && <br />}</span>
    }
    if (line.startsWith('## ')) {
      processed = <span key={i} className="font-bold text-base block mt-2 mb-1">{line.slice(3)}</span>
      return <span key={i}>{processed}{i < lines.length - 1 && <br />}</span>
    }
    if (line.startsWith('# ')) {
      processed = <span key={i} className="font-bold text-lg block mt-2 mb-1">{line.slice(2)}</span>
      return <span key={i}>{processed}{i < lines.length - 1 && <br />}</span>
    }
    if (line.startsWith('- ') || line.startsWith('* ')) {
      return <span key={i} className="block pl-3 relative before:content-[''] before:absolute before:left-0 before:top-[0.6em] before:w-1.5 before:h-1.5 before:rounded-full before:bg-current before:opacity-40">{line.slice(2)}{i < lines.length - 1 && <br />}</span>
    }

    // Bold
    const boldParts = line.split(/\*\*(.*?)\*\*/g)
    if (boldParts.length > 1) {
      processed = boldParts.map((part, j) => j % 2 === 1 ? <strong key={j}>{part}</strong> : part)
    }

    return <span key={i}>{processed}{i < lines.length - 1 && <br />}</span>
  })
}

// ── Confidence Dot Component ───────────────────────────────────────────
function ConfidenceDot({ confidence }: { confidence?: string }) {
  if (!confidence) return null
  const colorMap: Record<string, string> = {
    high: 'bg-emerald-400',
    medium: 'bg-amber-400',
    low: 'bg-red-400',
  }
  const color = colorMap[confidence] ?? 'bg-gray-400'
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <span className={`inline-block w-2 h-2 rounded-full ${color}`} />
      {confidence}
    </span>
  )
}

// ── Typing Indicator ───────────────────────────────────────────────────
function TypingIndicator() {
  return (
    <div className="flex items-end gap-2 max-w-[80%]">
      <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
        <span className="text-primary text-xs font-bold">CS</span>
      </div>
      <div className="bg-card/80 backdrop-blur-md border border-border/50 rounded-2xl rounded-bl-md px-4 py-3 shadow-md">
        <div className="flex gap-1.5 items-center h-5">
          <span className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: '0ms' }} />
          <span className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: '150ms' }} />
          <span className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: '300ms' }} />
        </div>
      </div>
    </div>
  )
}

// ── Agent Message Component ────────────────────────────────────────────
function AgentMessage({ msg }: { msg: ChatMessage }) {
  const data = msg.data
  return (
    <div className="flex items-end gap-2 max-w-[85%]">
      <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 mb-1">
        <span className="text-primary text-xs font-bold">CS</span>
      </div>
      <div className="flex flex-col gap-1.5 min-w-0">
        <div className={`bg-card/80 backdrop-blur-md border border-border/50 rounded-2xl rounded-bl-md px-4 py-3 shadow-md ${msg.isError ? 'border-destructive/30' : ''}`}>
          {msg.isError && (
            <div className="flex items-center gap-1.5 text-destructive text-xs mb-2">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>Something went wrong</span>
            </div>
          )}
          <div className="text-sm leading-relaxed text-card-foreground" style={{ letterSpacing: '-0.01em' }}>
            {renderMarkdown(msg.text)}
          </div>
          {data && (
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              {data.category && (
                <Badge variant="secondary" className="text-[10px] px-2 py-0.5 font-medium bg-primary/10 text-primary border-0">
                  {data.category}
                </Badge>
              )}
              <ConfidenceDot confidence={data.confidence} />
            </div>
          )}
        </div>
        {data?.needs_escalation && (
          <div className="flex items-start gap-2 px-3 py-2 bg-amber-50/80 backdrop-blur-sm border border-amber-200/50 rounded-xl text-xs text-amber-800">
            <Info className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
            <span>{data.escalation_reason || 'This query may benefit from human support.'}</span>
          </div>
        )}
        {data?.follow_up_suggestion && (
          <div className="px-3 py-2 bg-primary/5 border border-primary/10 rounded-xl text-xs text-primary/80 italic">
            {data.follow_up_suggestion}
          </div>
        )}
        <span className="text-[10px] text-muted-foreground pl-1">{msg.timestamp}</span>
      </div>
    </div>
  )
}

// ── User Message Component ─────────────────────────────────────────────
function UserMessage({ msg }: { msg: ChatMessage }) {
  return (
    <div className="flex justify-end">
      <div className="flex flex-col items-end gap-1 max-w-[75%]">
        <div className="bg-primary text-primary-foreground rounded-2xl rounded-br-md px-4 py-3 shadow-md">
          <p className="text-sm leading-relaxed" style={{ letterSpacing: '-0.01em' }}>{msg.text}</p>
        </div>
        <span className="text-[10px] text-muted-foreground pr-1">{msg.timestamp}</span>
      </div>
    </div>
  )
}

// ── Sidebar Tab Type ───────────────────────────────────────────────────
type SidebarTab = 'history' | 'kb'

// ── Main Component ─────────────────────────────────────────────────────
export default function Home() {
  // ── Time State (hydration-safe) ──
  const [currentTimeLabel, setCurrentTimeLabel] = useState('')
  useEffect(() => {
    setCurrentTimeLabel(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))
  }, [])

  // ── Core State ──
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [sessionId, setSessionId] = useState('')
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [sampleDataOn, setSampleDataOn] = useState(false)
  const [showQuickReplies, setShowQuickReplies] = useState(true)

  // ── Sidebar State ──
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('history')
  const [historySearch, setHistorySearch] = useState('')

  // ── Conversation History ──
  const [conversations, setConversations] = useState<ConversationSession[]>([])
  const [currentConvId, setCurrentConvId] = useState('')

  // ── Knowledge Base State ──
  const [kbDocuments, setKbDocuments] = useState<RAGDocument[]>([])
  const [kbLoading, setKbLoading] = useState(false)
  const [kbError, setKbError] = useState<string | null>(null)
  const [uploadStatus, setUploadStatus] = useState<string | null>(null)
  const [crawlUrl, setCrawlUrl] = useState('')
  const [crawlLoading, setCrawlLoading] = useState(false)
  const [isDragging, setIsDragging] = useState(false)

  // ── Refs ──
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // ── Initialize session ──
  useEffect(() => {
    const newSessionId = generateSessionId()
    setSessionId(newSessionId)
    setCurrentConvId(generateId())

    // Load saved conversations from localStorage
    try {
      const saved = localStorage.getItem('cs_conversations')
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed)) {
          setConversations(parsed)
        }
      }
    } catch {
      // ignore parse errors
    }
  }, [])

  // ── Auto-scroll ──
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isLoading])

  // ── Auto-resize textarea ──
  const adjustTextarea = useCallback(() => {
    const ta = textareaRef.current
    if (ta) {
      ta.style.height = 'auto'
      ta.style.height = Math.min(ta.scrollHeight, 120) + 'px'
    }
  }, [])

  // ── Save conversation to history ──
  const saveConversation = useCallback((msgs: ChatMessage[], convId: string, sessId: string) => {
    if (msgs.length === 0) return
    const userMsgs = msgs.filter(m => m.role === 'user')
    const preview = userMsgs.length > 0 ? userMsgs[0].text : 'New conversation'
    const title = preview.length > 40 ? preview.slice(0, 40) + '...' : preview

    setConversations(prev => {
      const existing = prev.findIndex(c => c.id === convId)
      const entry: ConversationSession = {
        id: convId,
        sessionId: sessId,
        title,
        preview,
        createdAt: new Date().toISOString(),
        messages: msgs,
      }
      let updated: ConversationSession[]
      if (existing >= 0) {
        updated = [...prev]
        updated[existing] = entry
      } else {
        updated = [entry, ...prev]
      }
      // Keep last 20
      const capped = updated.slice(0, 20)
      try {
        localStorage.setItem('cs_conversations', JSON.stringify(capped))
      } catch {
        // ignore quota errors
      }
      return capped
    })
  }, [])

  // ── Get current time string (hydration-safe) ──
  const getNowTimestamp = useCallback((): string => {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }, [])

  // ── Send message ──
  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim() || isLoading) return

    const trimmed = text.trim()
    setInputValue('')
    setShowQuickReplies(false)
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }

    const userMsg: ChatMessage = {
      id: generateId(),
      role: 'user',
      text: trimmed,
      timestamp: getNowTimestamp(),
    }

    setMessages(prev => {
      const updated = [...prev, userMsg]
      return updated
    })

    setIsLoading(true)
    setActiveAgentId(AGENT_ID)

    try {
      const result = await callAIAgent(trimmed, AGENT_ID, { session_id: sessionId })

      let agentMsg: ChatMessage

      if (result.success && result.response) {
        const agentResponse = result.response
        const answer = agentResponse?.result?.data?.answer || agentResponse?.result?.summary || 'I received your message but could not generate a response.'
        const respData: AgentResponseData = {
          answer: agentResponse?.result?.data?.answer,
          category: agentResponse?.result?.data?.category,
          confidence: agentResponse?.result?.data?.confidence,
          needs_escalation: agentResponse?.result?.data?.needs_escalation,
          escalation_reason: agentResponse?.result?.data?.escalation_reason,
          follow_up_suggestion: agentResponse?.result?.data?.follow_up_suggestion,
        }

        agentMsg = {
          id: generateId(),
          role: 'agent',
          text: answer,
          timestamp: getNowTimestamp(),
          data: respData,
        }
      } else {
        agentMsg = {
          id: generateId(),
          role: 'agent',
          text: result?.error || 'Sorry, something went wrong. Please try again.',
          timestamp: getNowTimestamp(),
          isError: true,
        }
      }

      setMessages(prev => {
        const updated = [...prev, agentMsg]
        saveConversation(updated, currentConvId, sessionId)
        return updated
      })
    } catch {
      const errorMsg: ChatMessage = {
        id: generateId(),
        role: 'agent',
        text: 'A network error occurred. Please check your connection and try again.',
        timestamp: getNowTimestamp(),
        isError: true,
      }
      setMessages(prev => {
        const updated = [...prev, errorMsg]
        saveConversation(updated, currentConvId, sessionId)
        return updated
      })
    } finally {
      setIsLoading(false)
      setActiveAgentId(null)
    }
  }, [isLoading, sessionId, currentConvId, getNowTimestamp, saveConversation])

  // ── New conversation ──
  const startNewConversation = useCallback(() => {
    if (messages.length > 0) {
      saveConversation(messages, currentConvId, sessionId)
    }
    const newSessId = generateSessionId()
    const newConvId = generateId()
    setSessionId(newSessId)
    setCurrentConvId(newConvId)
    setMessages([])
    setShowQuickReplies(true)
    setInputValue('')
    setSampleDataOn(false)
  }, [messages, currentConvId, sessionId, saveConversation])

  // ── Load conversation from history ──
  const loadConversation = useCallback((conv: ConversationSession) => {
    if (messages.length > 0) {
      saveConversation(messages, currentConvId, sessionId)
    }
    setMessages(conv.messages)
    setSessionId(conv.sessionId)
    setCurrentConvId(conv.id)
    setShowQuickReplies(false)
    setSidebarOpen(false)
    setSampleDataOn(false)
  }, [messages, currentConvId, sessionId, saveConversation])

  // ── Sample data toggle ──
  useEffect(() => {
    if (sampleDataOn) {
      setMessages(SAMPLE_MESSAGES)
      setShowQuickReplies(false)
    } else {
      if (messages === SAMPLE_MESSAGES) {
        setMessages([])
        setShowQuickReplies(true)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sampleDataOn])

  // ── Knowledge Base: Fetch Documents ──
  const fetchKBDocuments = useCallback(async () => {
    setKbLoading(true)
    setKbError(null)
    try {
      const result = await getDocuments(RAG_ID)
      if (result.success && Array.isArray(result.documents)) {
        setKbDocuments(result.documents)
      } else {
        setKbError(result.error || 'Failed to load documents')
      }
    } catch {
      setKbError('Network error loading documents')
    } finally {
      setKbLoading(false)
    }
  }, [])

  // Fetch documents when KB tab opens
  useEffect(() => {
    if (sidebarTab === 'kb' && sidebarOpen) {
      fetchKBDocuments()
    }
  }, [sidebarTab, sidebarOpen, fetchKBDocuments])

  // ── Knowledge Base: Upload ──
  const handleFileUpload = useCallback(async (files: FileList | File[]) => {
    const fileArr = Array.from(files)
    if (fileArr.length === 0) return

    for (const file of fileArr) {
      const validation = validateFile(file)
      if (!validation.valid) {
        setUploadStatus(validation.error || 'Unsupported file type')
        return
      }
    }

    setKbLoading(true)
    setUploadStatus('Uploading...')

    for (const file of fileArr) {
      try {
        const result = await uploadAndTrainDocument(RAG_ID, file)
        if (result.success) {
          setUploadStatus(`Uploaded ${file.name} successfully`)
        } else {
          setUploadStatus(result.error || `Failed to upload ${file.name}`)
        }
      } catch {
        setUploadStatus(`Error uploading ${file.name}`)
      }
    }

    await fetchKBDocuments()
    setKbLoading(false)
    setTimeout(() => setUploadStatus(null), 3000)
  }, [fetchKBDocuments])

  // ── Knowledge Base: Delete ──
  const handleDeleteDoc = useCallback(async (fileName: string) => {
    setKbLoading(true)
    try {
      const result = await deleteDocuments(RAG_ID, [fileName])
      if (result.success) {
        setKbDocuments(prev => prev.filter(d => d.fileName !== fileName))
      } else {
        setKbError(result.error || 'Failed to delete document')
      }
    } catch {
      setKbError('Network error deleting document')
    } finally {
      setKbLoading(false)
    }
  }, [])

  // ── Knowledge Base: Crawl ──
  const handleCrawl = useCallback(async () => {
    if (!crawlUrl.trim()) return
    setCrawlLoading(true)
    try {
      const result = await crawlWebsite(RAG_ID, crawlUrl.trim())
      if (result.success) {
        setUploadStatus('Website crawled successfully')
        setCrawlUrl('')
        await fetchKBDocuments()
      } else {
        setUploadStatus(result.error || 'Failed to crawl website')
      }
    } catch {
      setUploadStatus('Network error crawling website')
    } finally {
      setCrawlLoading(false)
      setTimeout(() => setUploadStatus(null), 3000)
    }
  }, [crawlUrl, fetchKBDocuments])

  // ── Drag and Drop ──
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileUpload(e.dataTransfer.files)
    }
  }, [handleFileUpload])

  // ── Filtered history ──
  const filteredConversations = conversations.filter(c => {
    if (!historySearch.trim()) return true
    const q = historySearch.toLowerCase()
    return c.title.toLowerCase().includes(q) || c.preview.toLowerCase().includes(q)
  })

  // ── Visible messages ──
  const displayMessages = messages

  // ── Greeting message (always first) ──
  const welcomeMessage: ChatMessage = {
    id: 'welcome',
    role: 'agent',
    text: 'Welcome to Customer Support! I can help you with questions about our services, policies, and account-related inquiries. How can I assist you today?',
    timestamp: currentTimeLabel || '...',
  }

  return (
    <div style={THEME_VARS} className="min-h-screen bg-background text-foreground font-sans" >
      {/* Background gradient */}
      <div className="fixed inset-0 pointer-events-none" style={{ background: 'linear-gradient(135deg, hsl(160 40% 94%) 0%, hsl(180 35% 93%) 30%, hsl(160 35% 95%) 60%, hsl(140 40% 94%) 100%)' }} />

      {/* Main Layout */}
      <div className="relative flex h-screen overflow-hidden">

        {/* ── Sidebar Overlay (mobile) ── */}
        {sidebarOpen && (
          <div className="fixed inset-0 bg-black/20 backdrop-blur-sm z-30 lg:hidden" onClick={() => setSidebarOpen(false)} />
        )}

        {/* ── Sidebar ── */}
        <div className={`fixed lg:relative z-40 h-full flex flex-col bg-card/90 backdrop-blur-xl border-r border-border/50 shadow-xl transition-all duration-300 ${sidebarOpen ? 'w-80 translate-x-0' : 'w-0 -translate-x-full lg:w-0 lg:-translate-x-full'}`}>
          {sidebarOpen && (
            <div className="flex flex-col h-full w-80">
              {/* Sidebar Header */}
              <div className="flex items-center justify-between p-4 border-b border-border/50">
                <h2 className="font-semibold text-sm text-foreground tracking-tight">Menu</h2>
                <button onClick={() => setSidebarOpen(false)} className="p-1.5 rounded-lg hover:bg-muted transition-colors">
                  <X className="w-4 h-4 text-muted-foreground" />
                </button>
              </div>

              {/* Tab Switcher */}
              <div className="flex border-b border-border/50">
                <button onClick={() => setSidebarTab('history')} className={`flex-1 py-2.5 text-xs font-medium transition-colors ${sidebarTab === 'history' ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground hover:text-foreground'}`}>
                  Conversations
                </button>
                <button onClick={() => setSidebarTab('kb')} className={`flex-1 py-2.5 text-xs font-medium transition-colors ${sidebarTab === 'kb' ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground hover:text-foreground'}`}>
                  Knowledge Base
                </button>
              </div>

              {/* Tab Content */}
              <ScrollArea className="flex-1">
                {sidebarTab === 'history' ? (
                  <div className="p-3 space-y-3">
                    {/* New Conversation Button */}
                    <Button onClick={startNewConversation} variant="outline" className="w-full justify-start gap-2 text-xs border-border/50 hover:bg-primary/5 hover:text-primary hover:border-primary/30">
                      <Plus className="w-3.5 h-3.5" />
                      New Conversation
                    </Button>

                    {/* Search */}
                    <div className="relative">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                      <Input placeholder="Search conversations..." value={historySearch} onChange={(e) => setHistorySearch(e.target.value)} className="pl-8 h-8 text-xs bg-muted/50 border-border/50" />
                    </div>

                    <Separator className="bg-border/50" />

                    {/* Conversation List */}
                    {filteredConversations.length === 0 ? (
                      <div className="text-center py-8">
                        <p className="text-xs text-muted-foreground">No conversations yet</p>
                        <p className="text-[10px] text-muted-foreground mt-1">Your chat history will appear here</p>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {filteredConversations.map(conv => (
                          <button key={conv.id} onClick={() => loadConversation(conv)} className={`w-full text-left p-3 rounded-xl transition-all text-xs group hover:bg-primary/5 ${conv.id === currentConvId ? 'bg-primary/10 border border-primary/20' : 'border border-transparent'}`}>
                            <p className="font-medium text-foreground truncate">{conv.title}</p>
                            <p className="text-[10px] text-muted-foreground mt-0.5">{conv.messages.length} messages</p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-3 space-y-3">
                    {/* Upload Area */}
                    <div onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop} className={`border-2 border-dashed rounded-xl p-4 text-center transition-all cursor-pointer hover:border-primary/50 hover:bg-primary/5 ${isDragging ? 'border-primary bg-primary/10' : 'border-border/50'}`} onClick={() => fileInputRef.current?.click()}>
                      <Upload className="w-5 h-5 mx-auto text-muted-foreground mb-2" />
                      <p className="text-xs font-medium text-foreground">Drop files here or click to upload</p>
                      <p className="text-[10px] text-muted-foreground mt-1">PDF, DOCX, TXT supported</p>
                      <input ref={fileInputRef} type="file" className="hidden" accept=".pdf,.docx,.txt" multiple onChange={(e) => { if (e.target.files) handleFileUpload(e.target.files); e.target.value = '' }} />
                    </div>

                    {/* Upload Status */}
                    {uploadStatus && (
                      <div className={`text-xs p-2.5 rounded-lg ${uploadStatus.includes('success') ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/50' : 'bg-amber-50 text-amber-700 border border-amber-200/50'}`}>
                        {uploadStatus.includes('success') ? <Check className="w-3.5 h-3.5 inline mr-1.5" /> : <AlertCircle className="w-3.5 h-3.5 inline mr-1.5" />}
                        {uploadStatus}
                      </div>
                    )}

                    {/* Website Crawl */}
                    <div className="space-y-2">
                      <Label className="text-xs font-medium text-foreground">Add Web Content</Label>
                      <div className="flex gap-2">
                        <Input placeholder="https://example.com" value={crawlUrl} onChange={(e) => setCrawlUrl(e.target.value)} className="h-8 text-xs bg-muted/50 border-border/50 flex-1" />
                        <Button size="sm" onClick={handleCrawl} disabled={!crawlUrl.trim() || crawlLoading} className="h-8 px-3 text-xs bg-primary text-primary-foreground hover:bg-primary/90">
                          {crawlLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ExternalLink className="w-3.5 h-3.5" />}
                        </Button>
                      </div>
                    </div>

                    <Separator className="bg-border/50" />

                    {/* Documents List */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-medium text-foreground">Documents</Label>
                        <button onClick={fetchKBDocuments} className="p-1 rounded hover:bg-muted transition-colors" disabled={kbLoading}>
                          <Loader2 className={`w-3 h-3 text-muted-foreground ${kbLoading ? 'animate-spin' : ''}`} />
                        </button>
                      </div>

                      {kbError && (
                        <p className="text-[10px] text-destructive flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" />
                          {kbError}
                        </p>
                      )}

                      {kbLoading && kbDocuments.length === 0 ? (
                        <div className="space-y-2">
                          {[1, 2, 3].map(i => (
                            <div key={i} className="animate-pulse bg-muted/50 rounded-lg h-12" />
                          ))}
                        </div>
                      ) : kbDocuments.length === 0 ? (
                        <p className="text-[10px] text-muted-foreground text-center py-4">No documents uploaded yet</p>
                      ) : (
                        <div className="space-y-1.5">
                          {kbDocuments.map((doc, i) => (
                            <div key={doc.id || doc.fileName || i} className="flex items-center gap-2 p-2.5 bg-muted/30 rounded-lg group hover:bg-muted/50 transition-colors">
                              <FileText className="w-4 h-4 text-primary/60 flex-shrink-0" />
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-medium text-foreground truncate">{doc.fileName}</p>
                                <p className="text-[10px] text-muted-foreground">{doc.fileType?.toUpperCase()}{doc.fileSize ? ` - ${formatFileSize(doc.fileSize)}` : ''}</p>
                              </div>
                              <button onClick={() => handleDeleteDoc(doc.fileName)} className="p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-destructive/10 transition-all">
                                <Trash2 className="w-3.5 h-3.5 text-destructive" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </ScrollArea>
            </div>
          )}
        </div>

        {/* ── Main Chat Area ── */}
        <div className="flex-1 flex flex-col h-full min-w-0">

          {/* Header */}
          <div className="relative flex items-center justify-between px-4 py-3 bg-card/60 backdrop-blur-xl border-b border-border/50 shadow-sm z-10">
            <div className="flex items-center gap-3">
              <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-2 rounded-xl hover:bg-muted transition-colors">
                <Menu className="w-5 h-5 text-foreground" />
              </button>
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center">
                  <span className="text-primary text-sm font-bold">CS</span>
                </div>
                <div>
                  <h1 className="font-semibold text-sm text-foreground tracking-tight" style={{ letterSpacing: '-0.01em' }}>Customer Support</h1>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="text-[10px] text-muted-foreground">Online</span>
                  </div>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground cursor-pointer">Sample Data</Label>
                <Switch id="sample-toggle" checked={sampleDataOn} onCheckedChange={setSampleDataOn} className="data-[state=checked]:bg-primary" />
              </div>
              <Button onClick={startNewConversation} variant="ghost" size="sm" className="text-xs gap-1.5 text-muted-foreground hover:text-primary hover:bg-primary/5">
                <Plus className="w-3.5 h-3.5" />
                New
              </Button>
            </div>
          </div>

          {/* Messages */}
          <ScrollArea className="flex-1 px-4 py-4">
            <div className="max-w-3xl mx-auto space-y-4">
              {/* Welcome Message (always shown) */}
              <AgentMessage msg={welcomeMessage} />

              {/* Quick Reply Chips */}
              {showQuickReplies && displayMessages.length === 0 && !sampleDataOn && (
                <div className="flex flex-wrap gap-2 pl-10">
                  {QUICK_REPLIES.map(qr => (
                    <button key={qr.label} onClick={() => sendMessage(qr.message)} className="px-3.5 py-2 text-xs font-medium rounded-full border border-primary/20 text-primary bg-primary/5 hover:bg-primary/10 hover:border-primary/30 transition-all hover:shadow-sm active:scale-95">
                      {qr.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Chat Messages */}
              {displayMessages.map(msg => (
                msg.role === 'user' ? (
                  <UserMessage key={msg.id} msg={msg} />
                ) : (
                  <AgentMessage key={msg.id} msg={msg} />
                )
              ))}

              {/* Typing Indicator */}
              {isLoading && <TypingIndicator />}

              <div ref={messagesEndRef} />
            </div>
          </ScrollArea>

          {/* Input Bar */}
          <div className="border-t border-border/50 bg-card/60 backdrop-blur-xl p-3 z-10">
            <div className="max-w-3xl mx-auto">
              <div className="flex items-end gap-2 bg-background/80 backdrop-blur-sm border border-border/50 rounded-2xl p-1.5 shadow-sm focus-within:border-primary/30 focus-within:shadow-md transition-all">
                <textarea ref={textareaRef} value={inputValue} onChange={(e) => { if (e.target.value.length <= 500) { setInputValue(e.target.value); setTimeout(adjustTextarea, 0) } }} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(inputValue) } }} placeholder="Type your message..." rows={1} className="flex-1 resize-none bg-transparent border-0 outline-none text-sm text-foreground placeholder:text-muted-foreground px-3 py-2 max-h-[120px] leading-relaxed" style={{ letterSpacing: '-0.01em' }} />
                <Button onClick={() => sendMessage(inputValue)} disabled={!inputValue.trim() || isLoading} size="sm" className="h-9 w-9 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-40 transition-all flex-shrink-0">
                  {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </Button>
              </div>
              <div className="flex items-center justify-between mt-1.5 px-2">
                <p className="text-[10px] text-muted-foreground">Press Enter to send, Shift+Enter for new line</p>
                <p className={`text-[10px] ${inputValue.length > 450 ? 'text-amber-500' : 'text-muted-foreground'}`}>{inputValue.length}/500</p>
              </div>
            </div>
          </div>

          {/* Agent Info Footer */}
          <div className="border-t border-border/30 bg-card/40 backdrop-blur-sm px-4 py-2">
            <div className="max-w-3xl mx-auto flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full flex-shrink-0 ${activeAgentId ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'}`} />
                <span className="text-[10px] text-muted-foreground font-medium">{AGENT_NAME}</span>
                <span className="text-[10px] text-muted-foreground/60">|</span>
                <span className="text-[10px] text-muted-foreground/60">ID: {AGENT_ID.slice(0, 8)}...</span>
              </div>
              <span className="text-[10px] text-muted-foreground">
                {activeAgentId ? 'Processing...' : 'Ready'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
