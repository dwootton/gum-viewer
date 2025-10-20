import React, { useState, useEffect, useRef } from 'react';
import { AlertCircle, Loader2, Download, Upload, Database, MessageSquare } from 'lucide-react';
import * as use from '@tensorflow-models/universal-sentence-encoder';
import '@tensorflow/tfjs';
import { UMAP } from 'umap-js';

const PropositionEmbeddingViz = () => {
  const [propositions, setPropositions] = useState([]);
  const [currentDbPath, setCurrentDbPath] = useState<string | null>(null);
  const [status, setStatus] = useState('idle');
  const [embeddings, setEmbeddings] = useState([]);
  const [coordinates, setCoordinates] = useState([]);
  const [selectedPoint, setSelectedPoint] = useState(null);
  const [hoveredPoint, setHoveredPoint] = useState(null);
  const [tooltipData, setTooltipData] = useState<{ x: number; y: number; text: string } | null>(null);
  const [newPropositionIds, setNewPropositionIds] = useState<Set<number>>(new Set());
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const embeddingModelRef = useRef<any>(null);

  const umap2D = (vectors: number[][]) => {
    const umap = new UMAP({
      nComponents: 4,
      nNeighbors: Math.min(15, Math.max(2, Math.floor(vectors.length / 3))),
      minDist: 2,
      spread: 0.5,
    });
    
    const embedding = umap.fit(vectors);
    return embedding;
  };

  // Simple PCA implementation for dimensionality reduction (fallback)
  const pca2D = (vectors) => {
    const n = vectors.length;
    const d = vectors[0].length;
    
    // Center the data
    const mean = new Array(d).fill(0);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < d; j++) {
        mean[j] += vectors[i][j];
      }
    }
    for (let j = 0; j < d; j++) {
      mean[j] /= n;
    }
    
    const centered = vectors.map(v => v.map((val, i) => val - mean[i]));
    
    // Compute covariance matrix (using only first 50 dimensions for performance)
    const maxDim = Math.min(50, d);
    const cov = [];
    for (let i = 0; i < maxDim; i++) {
      cov[i] = [];
      for (let j = 0; j < maxDim; j++) {
        let sum = 0;
        for (let k = 0; k < n; k++) {
          sum += centered[k][i] * centered[k][j];
        }
        cov[i][j] = sum / (n - 1);
      }
    }
    
    // Simple power iteration for first 2 principal components
    const pc1 = powerIteration(cov, 100);
    const pc2 = powerIteration(makeOrthogonal(cov, pc1), 100);
    
    // Project data
    return centered.map(v => {
      const x = v.slice(0, maxDim).reduce((sum, val, i) => sum + val * pc1[i], 0);
      const y = v.slice(0, maxDim).reduce((sum, val, i) => sum + val * pc2[i], 0);
      return [x, y];
    });
  };

  const powerIteration = (matrix, iterations) => {
    const n = matrix.length;
    let v = Array(n).fill(0).map(() => Math.random() - 0.5);
    
    for (let iter = 0; iter < iterations; iter++) {
      const newV = Array(n).fill(0);
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          newV[i] += matrix[i][j] * v[j];
        }
      }
      
      const norm = Math.sqrt(newV.reduce((sum, val) => sum + val * val, 0));
      v = newV.map(val => val / norm);
    }
    
    return v;
  };

  const makeOrthogonal = (matrix, v1) => {
    const n = matrix.length;
    const newMatrix = [];
    
    for (let i = 0; i < n; i++) {
      newMatrix[i] = [];
      for (let j = 0; j < n; j++) {
        newMatrix[i][j] = matrix[i][j];
      }
    }
    
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        newMatrix[i][j] -= v1[i] * v1[j];
      }
    }
    
    return newMatrix;
  };

  const loadEmbeddingModel = async () => {
    if (!embeddingModelRef.current) {
      try {
        setStatus('loading-model');
        console.log('Loading Universal Sentence Encoder...');
        embeddingModelRef.current = await use.load();
        console.log('Embedding model loaded successfully');
      } catch (error) {
        console.error('Failed to load embedding model:', error);
        setStatus('error');
        return null;
      }
    }
    return embeddingModelRef.current;
  };

  const computeSimpleEmbedding = (text: string) => {
    const words = text.toLowerCase().match(/\b\w+\b/g) || [];
    const embedding = new Array(128).fill(0);
    
    words.forEach((word, idx) => {
      const hash = word.split('').reduce((acc, char) => {
        return ((acc << 5) - acc) + char.charCodeAt(0);
      }, 0);
      
      const pos = Math.abs(hash) % 64;
      embedding[pos] += 1 / (idx + 1);
      embedding[pos + 64] += Math.cos(idx * 0.1);
    });
    
    const norm = Math.sqrt(embedding.reduce((sum, val) => sum + val * val, 0));
    return embedding.map(val => val / (norm || 1));
  };

  const computeEmbeddings = async () => {
    setStatus('computing');
    
    try {
      if (propositions.length === 0) {
        setStatus('idle');
        return;
      }
      
      let embeds = [];
      const model = await loadEmbeddingModel();
      
      if (model) {
        const texts = propositions.map(prop => `${prop.text} ${prop.reasoning}`);
        try {
          const embeddings = await model.embed(texts);
          const embeddingData = await embeddings.array();
          embeds = embeddingData;
          embeddings.dispose();
        } catch (error) {
          console.error('Error generating embeddings, using fallback:', error);
          embeds = propositions.map(prop => {
            const fullText = `${prop.text} ${prop.reasoning}`;
            return computeSimpleEmbedding(fullText);
          });
        }
      } else {
        console.log('Using simple embeddings (model not available)');
        embeds = propositions.map(prop => {
          const fullText = `${prop.text} ${prop.reasoning}`;
          return computeSimpleEmbedding(fullText);
        });
      }
      
      if (embeds.length === 0 || !embeds[0]) {
        console.error('No embeddings generated');
        setStatus('error');
        return;
      }
      
      setEmbeddings(embeds);
      
      // Reduce to 2D using UMAP
      let coords2d;
      try {
        coords2d = umap2D(embeds);
      } catch (error) {
        console.error('UMAP failed, falling back to PCA:', error);
        coords2d = pca2D(embeds);
      }
      
      // Normalize coordinates to [0, 1]
      const xs = coords2d.map(c => c[0]);
      const ys = coords2d.map(c => c[1]);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      
      const normalized = coords2d.map(([x, y]) => ({
        x: (x - minX) / (maxX - minX || 1),
        y: (y - minY) / (maxY - minY || 1)
      }));
      
      setCoordinates(normalized);
      setStatus('complete');
    } catch (error) {
      console.error('Error computing embeddings:', error);
      setStatus('error');
    }
  };

  const loadPropositions = async () => {
    if (window.electronAPI) {
      setStatus('loading');
      const result = await window.electronAPI.getPropositions();
      if (result.success && result.data) {
        setPropositions(result.data);
        setStatus('idle');
      } else {
        console.error('Failed to load propositions:', result.error);
        setStatus('error');
      }
    }
  };

  const loadCurrentDbPath = async () => {
    if (window.electronAPI) {
      const result = await window.electronAPI.getCurrentDbPath();
      if (result.success) {
        setCurrentDbPath(result.path || null);
      }
    }
  };

  const handleUploadDatabase = async () => {
    if (window.electronAPI) {
      const selectResult = await window.electronAPI.selectDatabaseFile();
      
      if (selectResult.success && selectResult.filePath) {
        setStatus('loading');
        const loadResult = await window.electronAPI.loadDatabase(selectResult.filePath);
        
        if (loadResult.success) {
          setCurrentDbPath(loadResult.path || null);
          await loadPropositions();
        } else {
          console.error('Failed to load database:', loadResult.error);
          setStatus('error');
        }
      }
    }
  };

  useEffect(() => {
    loadPropositions();
    loadCurrentDbPath();
    
    if (window.electronAPI) {
      window.electronAPI.onNewPropositions((newProps) => {
        console.log('New propositions detected:', newProps);
        
        setPropositions(prev => [...newProps, ...prev]);
        
        const newIds = new Set(newProps.map(p => p.id));
        setNewPropositionIds(newIds);
        
        setTimeout(() => {
          setNewPropositionIds(new Set());
        }, 3000);
      });
    }
    
    return () => {
      if (window.electronAPI) {
        window.electronAPI.removeNewPropositionsListener();
      }
    };
  }, []);

  useEffect(() => {
    if (propositions.length > 0) {
      computeEmbeddings();
    }
  }, [propositions]);

  useEffect(() => {
    if (coordinates.length === 0 || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    
    canvas.width = rect.width * window.devicePixelRatio;
    canvas.height = rect.height * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    
    const width = rect.width;
    const height = rect.height;
    const padding = 40;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);

    // Draw grid
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 10; i++) {
      const x = padding + (width - 2 * padding) * (i / 10);
      ctx.beginPath();
      ctx.moveTo(x, padding);
      ctx.lineTo(x, height - padding);
      ctx.stroke();
      
      const y = padding + (height - 2 * padding) * (i / 10);
      ctx.beginPath();
      ctx.moveTo(padding, y);
      ctx.lineTo(width - padding, y);
      ctx.stroke();
    }

    // Draw axes
    ctx.strokeStyle = '#404040';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padding, padding);
    ctx.lineTo(padding, height - padding);
    ctx.lineTo(width - padding, height - padding);
    ctx.stroke();

    // Draw points
    coordinates.forEach((coord, idx) => {
      const x = padding + coord.x * (width - 2 * padding);
      const y = padding + (1 - coord.y) * (height - 2 * padding);
      
      const isSelected = selectedPoint === idx;
      const isHovered = hoveredPoint === idx;
      const prop = propositions[idx];
      const isNew = newPropositionIds.has(prop.id);
      
      // Draw connection lines for 5 nearest neighbors
      if (isSelected || isHovered) {
        const distances = coordinates.map((otherCoord, otherIdx) => {
          if (otherIdx === idx) return { idx: otherIdx, dist: Infinity };
          const dx = coord.x - otherCoord.x;
          const dy = coord.y - otherCoord.y;
          return { idx: otherIdx, dist: Math.sqrt(dx * dx + dy * dy) };
        });
        
        distances.sort((a, b) => a.dist - b.dist);
        const nearest5 = distances.slice(0, 5);
        
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 1.5;
        nearest5.forEach(({ idx: otherIdx }) => {
          const otherCoord = coordinates[otherIdx];
          const ox = padding + otherCoord.x * (width - 2 * padding);
          const oy = padding + (1 - otherCoord.y) * (height - 2 * padding);
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(ox, oy);
          ctx.stroke();
        });
      }
      
      // Draw point
      const size = isSelected ? 8 : isHovered ? 7 : 5;
      
      // Outer glow for selected/hovered/new
      if (isSelected || isHovered || isNew) {
        ctx.beginPath();
        ctx.arc(x, y, size + 4, 0, 2 * Math.PI);
        ctx.fillStyle = isNew ? 'rgba(34, 197, 94, 0.3)' : 'rgba(255, 255, 255, 0.15)';
        ctx.fill();
      }
      
      // Pulsing ring for new items
      if (isNew) {
        const pulseSize = size + 8 + Math.sin(Date.now() / 200) * 3;
        ctx.beginPath();
        ctx.arc(x, y, pulseSize, 0, 2 * Math.PI);
        ctx.strokeStyle = 'rgba(34, 197, 94, 0.6)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      
      // Main point (square for geometric feel)
      ctx.fillStyle = isNew
        ? '#22c55e'
        : isSelected 
        ? '#ffffff' 
        : isHovered 
        ? '#cccccc' 
        : '#808080';
      ctx.fillRect(x - size/2, y - size/2, size, size);
      
      // Border
      ctx.strokeStyle = isNew ? '#22c55e' : isSelected || isHovered ? '#ffffff' : '#404040';
      ctx.lineWidth = isNew ? 2 : 1;
      ctx.strokeRect(x - size/2, y - size/2, size, size);
      
      // Draw ID label
      ctx.fillStyle = isSelected || isHovered ? '#ffffff' : '#666666';
      ctx.font = '600 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(prop.id.toString(), x, y - size - 6);
    });

  }, [coordinates, selectedPoint, hoveredPoint, propositions, newPropositionIds]);
  
  useEffect(() => {
    if (newPropositionIds.size > 0) {
      const interval = setInterval(() => {
        if (canvasRef.current) {
          const canvas = canvasRef.current;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const event = new Event('resize');
            window.dispatchEvent(event);
          }
        }
      }, 50);
      
      return () => clearInterval(interval);
    }
  }, [newPropositionIds]);

  const handleCanvasClick = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const width = rect.width;
    const height = rect.height;
    const padding = 40;

    let clickedIdx = null;
    coordinates.forEach((coord, idx) => {
      const px = padding + coord.x * (width - 2 * padding);
      const py = padding + (1 - coord.y) * (height - 2 * padding);
      const dist = Math.sqrt((x - px) ** 2 + (y - py) ** 2);
      if (dist < 15) {
        clickedIdx = idx;
      }
    });

    setSelectedPoint(clickedIdx);
  };

  const handleCanvasMove = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const width = rect.width;
    const height = rect.height;
    const padding = 40;

    let hoveredIdx = null;
    let tooltipInfo = null;
    coordinates.forEach((coord, idx) => {
      const px = padding + coord.x * (width - 2 * padding);
      const py = padding + (1 - coord.y) * (height - 2 * padding);
      const dist = Math.sqrt((x - px) ** 2 + (y - py) ** 2);
      if (dist < 15) {
        hoveredIdx = idx;
        const prop = propositions[idx];
        tooltipInfo = {
          x: e.clientX,
          y: e.clientY,
          text: prop.text.slice(0, 100) + (prop.text.length > 100 ? '...' : '')
        };
      }
    });

    setHoveredPoint(hoveredIdx);
    setTooltipData(tooltipInfo);
  };

  const addProposition = () => {
    const newId = Math.max(...propositions.map(p => p.id)) + 1;
    setPropositions([...propositions, {
      id: newId,
      proposition: "New proposition text...",
      evidence: "Add evidence here...",
      confidence: 5,
      relevance: 5,
      uuid: crypto.randomUUID(),
      active: 1
    }]);
    setStatus('idle');
  };

  const getShortPath = (path: string | null) => {
    if (!path) return 'Default';
    const parts = path.split('/');
    return parts.slice(-3).join('/');
  };

  const handleToggleChat = async () => {
    if (window.electronAPI) {
      await window.electronAPI.toggleChatWindow();
    }
  };

  return (
    <div className="w-full h-screen bg-black p-8 flex flex-col font-mono relative">
      <div className="flex justify-between items-center mb-8 pb-6 border-b border-neutral-800">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">EMBEDDING VISUALIZER</h1>
          <div className="flex items-center gap-3 mt-2">
            <p className="text-neutral-500 text-sm">Local embedding-based clustering</p>
            <div className="flex items-center gap-2 text-xs text-neutral-600">
              <Database size={12} />
              <span>{getShortPath(currentDbPath)}</span>
            </div>
          </div>
        </div>
        <div className="flex gap-3 items-center">
          {status === 'loading-model' && (
            <div className="flex items-center gap-2 text-neutral-400 text-sm">
              <Loader2 className="animate-spin" size={16} />
              <span>LOADING MODEL</span>
            </div>
          )}
          {status === 'computing' && (
            <div className="flex items-center gap-2 text-neutral-400 text-sm">
              <Loader2 className="animate-spin" size={16} />
              <span>COMPUTING</span>
            </div>
          )}
          {status === 'complete' && (
            <div className="flex items-center gap-2 text-neutral-400 text-sm">
              <div className="w-1.5 h-1.5 bg-white rounded-full" />
              <span>READY</span>
            </div>
          )}
          <button
            onClick={handleUploadDatabase}
            className="px-4 py-2 border border-neutral-800 text-white text-sm font-medium hover:border-neutral-600 transition-colors flex items-center gap-2"
          >
            <Upload size={14} />
            <span>LOAD DB</span>
          </button>
          <button
            onClick={() => { setStatus('idle'); computeEmbeddings(); }}
            className="px-4 py-2 bg-white text-black text-sm font-medium hover:bg-neutral-200 transition-colors"
          >
            RECOMPUTE
          </button>
          <button
            onClick={addProposition}
            className="px-4 py-2 border border-neutral-800 text-white text-sm font-medium hover:border-neutral-600 transition-colors"
          >
            ADD
          </button>
        </div>
      </div>

      <div className="flex-1 flex gap-6 overflow-hidden">
        <div className="flex-1 border border-neutral-800 p-6 flex flex-col overflow-hidden">
          <div className="flex justify-between items-start mb-4">
            <h2 className="text-xs font-bold text-neutral-400 tracking-wider">EMBEDDING SPACE</h2>
            <div className="text-xs text-neutral-600">
              {coordinates.length} POINTS
            </div>
          </div>
          <div ref={containerRef} className="flex-1 relative overflow-hidden">
            <canvas
              ref={canvasRef}
              onClick={handleCanvasClick}
              onMouseMove={handleCanvasMove}
              onMouseLeave={() => {
                setHoveredPoint(null);
                setTooltipData(null);
              }}
              className="w-full h-full cursor-crosshair"
            />
            {tooltipData && (
              <div
                className="fixed z-50 bg-black border border-neutral-700 px-3 py-2 text-xs text-white max-w-xs pointer-events-none"
                style={{
                  left: `${tooltipData.x + 10}px`,
                  top: `${tooltipData.y + 10}px`,
                }}
              >
                {tooltipData.text}
              </div>
            )}
          </div>
        </div>

        <div className="w-96 border border-neutral-800 p-6 overflow-y-auto">
          <h2 className="text-xs font-bold text-neutral-400 tracking-wider mb-6">
            {selectedPoint !== null ? 'SELECTED' : 'PROPOSITIONS'}
          </h2>
          
          {selectedPoint !== null ? (
            <div className="space-y-6">
              <div>
                <div className="flex justify-between items-start mb-4">
                  <span className="text-xs text-neutral-500 font-mono">ID {propositions[selectedPoint].id} • C{propositions[selectedPoint].confidence}</span>
                  <button
                    onClick={() => setSelectedPoint(null)}
                    className="text-neutral-600 hover:text-white transition-colors text-xl leading-none"
                  >
                    ×
                  </button>
                </div>
                <div className="p-4 border border-neutral-800 mb-4">
                  <p className="text-sm text-white leading-relaxed">{propositions[selectedPoint].text}</p>
                </div>
                <div className="space-y-4">
                  <div>
                    <span className="text-xs text-neutral-500 block mb-2">REASONING</span>
                    <p className="text-sm text-neutral-400 leading-relaxed">{propositions[selectedPoint].reasoning}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-4 pt-4 border-t border-neutral-900">
                    <div>
                      <span className="text-xs text-neutral-500 block mb-1">CONFIDENCE</span>
                      <div className="text-2xl font-bold text-white">{propositions[selectedPoint].confidence}</div>
                    </div>
                    <div>
                      <span className="text-xs text-neutral-500 block mb-1">DECAY</span>
                      <div className="text-2xl font-bold text-white">{propositions[selectedPoint].decay}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {propositions.map((prop, idx) => {
                const isNew = newPropositionIds.has(prop.id);
                return (
                  <div
                    key={prop.id}
                    onClick={() => setSelectedPoint(idx)}
                    onMouseEnter={() => setHoveredPoint(idx)}
                    onMouseLeave={() => setHoveredPoint(null)}
                    className={`p-4 border cursor-pointer transition-all ${
                      isNew
                        ? 'border-green-500 bg-green-950 animate-pulse'
                        : hoveredPoint === idx 
                        ? 'border-white bg-neutral-950' 
                        : 'border-neutral-800 hover:border-neutral-700'
                    }`}
                  >
                  <div className="flex justify-between items-start mb-2">
                    <span className="text-xs text-neutral-500 font-mono">ID {prop.id}</span>
                    <div className="flex gap-3 text-xs text-neutral-600">
                      <span>C {prop.confidence}</span>
                      <span>D {prop.decay}</span>
                    </div>
                  </div>
                    <p className="text-sm text-neutral-300 leading-relaxed line-clamp-2">{prop.text}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <button
        onClick={handleToggleChat}
        className="fixed top-8 right-8 w-14 h-14 bg-neutral-900 border-2 border-neutral-700 hover:border-white hover:bg-black transition-all flex items-center justify-center group z-50"
        title="Toggle Chat"
      >
        <MessageSquare className="text-neutral-400 group-hover:text-white transition-colors" size={24} />
      </button>
    </div>
  );
};

export default PropositionEmbeddingViz;