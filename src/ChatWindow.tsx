import React, { useState, useRef, useEffect } from 'react';
import { X, Send, Maximize2, MessageSquare } from 'lucide-react';

const ChatWindow = () => {
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; content: string }>>([
    { role: 'assistant', content: 'Hello! How can I help you today?' }
  ]);
  const [input, setInput] = useState('');
  const [isExpanded, setIsExpanded] = useState(false);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [hasDragged, setHasDragged] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = () => {
    if (!input.trim()) return;

    const userMessage = { role: 'user' as const, content: input };
    setMessages(prev => [...prev, userMessage]);
    setInput('');

    setTimeout(() => {
      const assistantMessage = { 
        role: 'assistant' as const, 
        content: 'This is a placeholder response. Connect to your LLM API to get real responses.' 
      };
      setMessages(prev => [...prev, assistantMessage]);
    }, 500);
  };

  const handleClose = async () => {
    if (window.electronAPI) {
      await window.electronAPI.closeChatWindow();
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    
    setIsDragging(true);
    setHasDragged(false);
    setDragStart({
      x: e.clientX - position.x,
      y: e.clientY - position.y
    });
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging) {
        const newX = e.clientX - dragStart.x;
        const newY = e.clientY - dragStart.y;
        
        if (Math.abs(newX - position.x) > 2 || Math.abs(newY - position.y) > 2) {
          setHasDragged(true);
        }
        
        setPosition({ x: newX, y: newY });
      }
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, dragStart, position]);

  if (!isExpanded) {
    return (
      <div className="w-full h-full" style={{ pointerEvents: 'none' }}>
        <div 
          className="w-6 h-6 bg-black border border-neutral-700 hover:border-white flex items-center justify-center cursor-move transition-colors"
          style={{
            position: 'absolute',
            left: `${position.x}px`,
            top: `${position.y}px`,
            pointerEvents: 'auto',
          }}
          onMouseEnter={() => {
            if (window.electronAPI) {
              window.electronAPI.setChatIgnoreMouse(false);
            }
          }}
          onMouseLeave={() => {
            if (window.electronAPI) {
              window.electronAPI.setChatIgnoreMouse(true);
            }
          }}
          onMouseDown={handleMouseDown}
          onClick={(e) => {
            if (!hasDragged) {
              setIsExpanded(true);
            }
          }}
        >
          <MessageSquare className="text-white" size={12} strokeWidth={2.5} />
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full" style={{ pointerEvents: 'none' }}>
      <div 
        className="w-60 flex flex-col font-mono shadow-2xl"
        style={{
          position: 'absolute',
          right: `calc(100vw - ${position.x + 24}px)`,
          top: `${position.y}px`,
          maxHeight: '100vh',
          pointerEvents: 'auto',
        }}
        onMouseEnter={() => {
          if (window.electronAPI) {
            window.electronAPI.setChatIgnoreMouse(false);
          }
        }}
        onMouseLeave={() => {
          if (window.electronAPI) {
            window.electronAPI.setChatIgnoreMouse(true);
          }
        }}
      >
      <div 
        ref={dragRef}
        className="bg-black border border-neutral-700 p-2 flex items-center justify-between cursor-move select-none"
        onMouseDown={handleMouseDown}
      >
        <h2 className="text-white text-xs font-bold tracking-wider">CHAT</h2>
        <div className="flex gap-1">
          <button
            onClick={() => setIsExpanded(false)}
            className="text-neutral-500 hover:text-white transition-colors p-0.5"
            title="Minimize"
          >
            <Maximize2 size={12} />
          </button>
          <button
            onClick={handleClose}
            className="text-neutral-500 hover:text-white transition-colors p-0.5"
            title="Close"
          >
            <X size={12} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3 bg-black border-l border-r border-neutral-700" style={{ maxHeight: 'calc(100vh - 120px)' }}>
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[90%] px-2 py-1.5 text-xs ${
                msg.role === 'user'
                  ? 'bg-white text-black'
                  : 'bg-neutral-900 text-neutral-200 border border-neutral-800'
              }`}
            >
              <p className="leading-relaxed whitespace-pre-wrap">{msg.content}</p>
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      <div className="border-t border-b border-neutral-700 p-2 bg-black">
        <div className="flex gap-1">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Type..."
            className="flex-1 bg-neutral-900 border border-neutral-800 text-white px-2 py-1 text-xs focus:outline-none focus:border-neutral-600 placeholder-neutral-600"
          />
          <button
            onClick={handleSend}
            disabled={!input.trim()}
            className="px-2 py-1 bg-white text-black hover:bg-neutral-200 disabled:bg-neutral-800 disabled:text-neutral-600 transition-colors"
          >
            <Send size={12} />
          </button>
        </div>
      </div>
    </div>
    </div>
  );
};

export default ChatWindow;
