import React, { createContext, useContext, useEffect, useState } from 'react';

export type Bulletin = {
  id: string;
  title: string;
  message: string;
  pinned?: boolean;
  createdAt: string; // ISO
  author?: string;
};

type BulletinContextType = {
  bulletins: Bulletin[];
  addBulletin: (b: Omit<Bulletin, 'id' | 'createdAt'>) => void;
  updateBulletin: (id: string, patch: Partial<Bulletin>) => void;
  removeBulletin: (id: string) => void;
};

const BulletinContext = createContext<BulletinContextType | undefined>(undefined);

export const useBulletins = () => {
  const ctx = useContext(BulletinContext);
  if (!ctx) throw new Error('useBulletins must be used within BulletinProvider');
  return ctx;
};

const STORAGE_KEY = 'bulletins_v1';

export const BulletinProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [bulletins, setBulletins] = useState<Bulletin[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setBulletins(JSON.parse(raw));
    } catch (e) {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(bulletins));
    } catch (e) {}
  }, [bulletins]);

  const addBulletin = (b: Omit<Bulletin, 'id' | 'createdAt'>) => {
    const newB: Bulletin = {
      ...b,
      id: String(Date.now()) + Math.random().toString(36).slice(2, 7),
      createdAt: new Date().toISOString(),
    };
    setBulletins((p) => [newB, ...p]);
  };

  const updateBulletin = (id: string, patch: Partial<Bulletin>) => {
    setBulletins((p) => p.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  const removeBulletin = (id: string) => {
    setBulletins((p) => p.filter((b) => b.id !== id));
  };

  return (
    <BulletinContext.Provider value={{ bulletins, addBulletin, updateBulletin, removeBulletin }}>
      {children}
    </BulletinContext.Provider>
  );
};
