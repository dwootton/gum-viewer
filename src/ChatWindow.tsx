import React, { useState, useRef, useEffect } from 'react';
import { X, Send, Maximize2, MessageSquare } from 'lucide-react';
import OpenAI from 'openai';
import * as use from '@tensorflow-models/universal-sentence-encoder';
import '@tensorflow/tfjs';

interface Proposition {
  id: number;
  text: string;
  reasoning: string;
  confidence: number;
  decay: number;
  created_at: string;
  updated_at: string;
  revision_group: string;
  version: number;
}

const ChatWindow = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [apiBaseUrl, setApiBaseUrl] = useState('http://localhost:1234/v1');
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
  const embeddingModelRef = useRef<any>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const loadEmbeddingModel = async () => {
    if (!embeddingModelRef.current) {
      try {
        embeddingModelRef.current = await use.load();
      } catch (error) {
        console.error('Failed to load embedding model:', error);
        return null;
      }
    }
    return embeddingModelRef.current;
  };

  const cosineSimilarity = (a: number[], b: number[]) => {
    const dotProduct = a.reduce((sum, val, i) => sum + val * b[i], 0);
    const magnitudeA = Math.sqrt(a.reduce((sum, val) => sum + val * val, 0));
    const magnitudeB = Math.sqrt(b.reduce((sum, val) => sum + val * val, 0));
    return dotProduct / (magnitudeA * magnitudeB);
  };

  const getPropositionContext = async (userInput: string): Promise<string> => {
    if (!window.electronAPI) return '';

    try {
      const recentResult = await window.electronAPI.getRecentPropositions(5);
      const allResult = await window.electronAPI.getPropositions();
      
      if (!recentResult.success || !allResult.success) return '';
      
      const recentProps: Proposition[] = recentResult.data || [];
      const allProps: Proposition[] = allResult.data || [];
      
      if (allProps.length === 0) return '';

      const model = await loadEmbeddingModel();
      if (!model) return formatPropositionTable(recentProps);

      const userEmbedding = await model.embed([userInput]);
      const userEmbeddingArray = await userEmbedding.array();
      const userVector = userEmbeddingArray[0];
      userEmbedding.dispose();

      const propsTexts = allProps.map(p => `${p.text} ${p.reasoning}`);
      const propsEmbeddings = await model.embed(propsTexts);
      const propsEmbeddingArray = await propsEmbeddings.array();
      propsEmbeddings.dispose();

      const similarities = allProps.map((prop, idx) => ({
        prop,
        similarity: cosineSimilarity(userVector, propsEmbeddingArray[idx])
      }));

      similarities.sort((a, b) => b.similarity - a.similarity);
      const closestProps = similarities.slice(0, 5).map(s => s.prop);

      const uniqueProps = new Map<number, Proposition>();
      [...recentProps, ...closestProps].forEach(p => uniqueProps.set(p.id, p));
      const combinedProps = Array.from(uniqueProps.values()).slice(0, 10);

      return formatPropositionTable(combinedProps);
    } catch (error) {
      console.error('Error getting proposition context:', error);
      return '';
    }
  };

  const formatPropositionTable = (props: Proposition[]): string => {
    if (props.length === 0) return '';
    
    let table = 'Here are some propositions about the user:\n\n';
    table += 'ID\tProposition\tEvidence / Description\n';
    table += props.map(p => 
      `${p.id}\t${p.text}\t${p.reasoning}`
    ).join('\n');
    return table;
  };

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage = { role: 'user' as const, content: input };
    setMessages(prev => [...prev, userMessage]);
    const userInput = input;
    setInput('');
    setIsLoading(true);

    const thinkingMessage = { role: 'assistant' as const, content: '...' };
    setMessages(prev => [...prev, thinkingMessage]);

    try {
      // Capture screenshot
      let screenshotData = '';
      if (window.electronAPI) {
        const screenshotResult = await window.electronAPI.captureScreenshot();
        if (screenshotResult.success && screenshotResult.screenshot) {
          screenshotData = screenshotResult.screenshot;
        }
      }

      const contextInfo = await getPropositionContext(userInput);
      
      let userContent: any = userInput;
      
      // If screenshot is available, send as vision message
      if (screenshotData) {
        userContent = [
          { type: 'text', text: userInput },
          { type: 'image_url', image_url: { url: screenshotData } }
        ];
      }
      
      const systemPrompt = contextInfo 
        ? `${contextInfo}\n\nThe user asked:\n${userInput}\n\nKeep your response short and succinct but covering the full message.`
        : null;

      const messagesToSend = contextInfo 
        ? [{ role: 'system', content: systemPrompt }, { role: 'user', content: userContent }]
        : [{ role: 'user', content: userInput }];

      if (!window.electronAPI) {
        throw new Error('Electron API not available');
      }

      const result = await window.electronAPI.chatCompletion({
        apiBaseUrl,
        messages: messagesToSend,
        temperature: 0.7,
      });

      if (!result.success) {
        throw new Error(result.error || 'Unknown error');
      }

      const assistantMessage = {
        role: 'assistant' as const,
        content: result.data.choices[0]?.message?.content || 'No response from model'
      };
      setMessages(prev => [...prev.slice(0, -1), assistantMessage]);
    } catch (error) {
      const errorMessage = {
        role: 'assistant' as const,
        content: `Error: ${error instanceof Error ? error.message : 'Failed to connect to LM Studio. Make sure it\'s running on ' + apiBaseUrl}`
      };
      setMessages(prev => [...prev.slice(0, -1), errorMessage]);
    } finally {
      setIsLoading(false);
    }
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
            disabled={!input.trim() || isLoading}
            className="px-2 py-1 bg-white text-black hover:bg-neutral-200 disabled:bg-neutral-800 disabled:text-neutral-600 transition-colors"
          >
            {isLoading ? '...' : <Send size={12} />}
          </button>
        </div>
      </div>
    </div>
    </div>
  );
};

export default ChatWindow;
