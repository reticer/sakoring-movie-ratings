import React from 'react';
import type { ReactNode } from 'react';
import { Toaster } from 'react-hot-toast';
import { Sidebar } from './Sidebar';

interface LayoutProps {
  children: ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ children }) => {
  return (
    <div className="min-h-screen bg-slate-900 text-slate-50 font-sans selection:bg-red-500/30">
      <Toaster
        position="top-center"
        containerStyle={{ zIndex: 11000 }}
        toastOptions={{
          duration: 2400,
          style: {
            background: '#18181b',
            color: '#fafafa',
            border: 'none',
            borderRadius: '9999px',
            padding: '10px 18px',
            boxShadow: '0 14px 36px rgba(0, 0, 0, 0.75)',
            fontSize: '13px',
            fontWeight: 600,
          },
          success: {
            iconTheme: {
              primary: '#dc2626',
              secondary: '#fafafa',
            },
          },
          error: {
            iconTheme: {
              primary: '#ef4444',
              secondary: '#fafafa',
            },
          },
        }}
      />
      <Sidebar />
      {/* Main Content Area: Offset by sidebar on desktop, padding for bottom nav on mobile */}
      <main className="md:ml-64 pb-24 md:pb-0 min-h-screen">
        {children}
      </main>
    </div>
  );
};
