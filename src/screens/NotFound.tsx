import React from 'react';
import { Link } from 'react-router-dom';

export const NotFoundScreen = () => {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '60vh',
        padding: '2rem',
        textAlign: 'center',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      <span
        style={{
          fontSize: '5rem',
          fontWeight: 800,
          color: '#ef4444',
          lineHeight: 1,
          marginBottom: '1rem',
        }}
      >
        404
      </span>
      <h1
        style={{
          fontSize: '1.75rem',
          fontWeight: 700,
          color: '#1e293b',
          margin: '0 0 0.5rem 0',
        }}
      >
        Página no encontrada
      </h1>
      <p
        style={{
          color: '#64748b',
          fontSize: '1rem',
          maxWidth: '400px',
          margin: '0 0 1.5rem 0',
        }}
      >
        La página que estás buscando no existe o ha sido movida.
      </p>
      <Link
        to="/"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.6rem 1.25rem',
          backgroundColor: '#2563eb',
          color: '#ffffff',
          borderRadius: '8px',
          textDecoration: 'none',
          fontWeight: 600,
          fontSize: '0.95rem',
          boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
          transition: 'background-color 0.15s ease',
        }}
      >
        Volver a Práctica
      </Link>
    </div>
  );
};

export default NotFoundScreen;
