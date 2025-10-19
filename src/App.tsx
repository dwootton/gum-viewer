import React, { useEffect, useState } from 'react';
import PropositionEmbeddingViz from './visualizer';
import ChatWindow from './ChatWindow';

function App() {
  const [route, setRoute] = useState('/');

  useEffect(() => {
    const handleHashChange = () => {
      setRoute(window.location.hash.slice(1) || '/');
    };

    handleHashChange();
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  if (route === '/chat') {
    return <ChatWindow />;
  }

  return <PropositionEmbeddingViz />;
}

export default App;
