import React from 'react';
import { BrowserRouter, Routes, Route, NavLink } from 'react-router-dom';
import { PracticeScreen } from './screens/Practice';
import { EditorScreen } from './screens/Editor';
import { NotFoundScreen } from './screens/NotFound';

export const App = () => {
  return (
    <BrowserRouter>
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0.75rem 2rem',
            borderBottom: '1px solid #e2e8f0',
            backgroundColor: '#ffffff',
            boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
          }}
        >
          <div style={{ fontWeight: 700, fontSize: '1.2rem', color: '#1e293b' }}>
            Graphy iEdu
          </div>
          <nav style={{ display: 'flex', gap: '0.75rem' }}>
            <NavLink
              to="/"
              style={({ isActive }) => ({
                textDecoration: 'none',
                fontWeight: 600,
                fontSize: '0.95rem',
                padding: '0.45rem 1rem',
                borderRadius: '8px',
                color: isActive ? '#2563eb' : '#64748b',
                backgroundColor: isActive ? '#eff6ff' : 'transparent',
                transition: 'all 0.15s ease',
              })}
            >
              Práctica
            </NavLink>
            <NavLink
              to="/editor"
              style={({ isActive }) => ({
                textDecoration: 'none',
                fontWeight: 600,
                fontSize: '0.95rem',
                padding: '0.45rem 1rem',
                borderRadius: '8px',
                color: isActive ? '#2563eb' : '#64748b',
                backgroundColor: isActive ? '#eff6ff' : 'transparent',
                transition: 'all 0.15s ease',
              })}
            >
              Editor
            </NavLink>
          </nav>
        </header>

        <main style={{ flex: 1 }}>
          <Routes>
            <Route path="/" element={<PracticeScreen />} />
            <Route path="/editor" element={<EditorScreen />} />
            <Route path="*" element={<NotFoundScreen />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
};

export default App;
