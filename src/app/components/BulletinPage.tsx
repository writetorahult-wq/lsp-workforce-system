import React, { useState } from 'react';
import { useBulletins, Bulletin } from '../contexts/BulletinContext';
import { useAuth } from '../contexts/AuthContext';
import { Trash2, PlusCircle, Pin } from 'lucide-react';

export const BulletinPage: React.FC = () => {
  const { bulletins, addBulletin, updateBulletin, removeBulletin } = useBulletins();
  const { user } = useAuth();
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');

  const canCreate = user?.role === 'hr_admin' || user?.role === 'team_leader';

  const handleCreate = () => {
    if (!title || !message) return;
    addBulletin({ title, message, pinned: false, author: user?.name });
    setTitle('');
    setMessage('');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Bulletin Board</h1>
      </div>

      {canCreate && (
        <div className="bg-white rounded-lg border p-4">
          <h3 className="font-semibold mb-2">Create Announcement</h3>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="w-full mb-2 px-3 py-2 border rounded" />
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Message" className="w-full mb-2 px-3 py-2 border rounded" />
          <div className="flex gap-2">
            <button onClick={handleCreate} className="px-4 py-2 bg-blue-600 text-white rounded">Publish</button>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {bulletins.map((b) => (
          <div key={b.id} className="bg-white rounded-lg border p-4 flex items-start justify-between">
            <div>
              <div className="flex items-center gap-3">
                <h3 className="font-semibold">{b.title}</h3>
                <span className="text-xs text-gray-500">{new Date(b.createdAt).toLocaleString()}</span>
              </div>
              <p className="text-sm text-gray-700 mt-1">{b.message}</p>
              <p className="text-xs text-gray-400 mt-2">{b.author}</p>
            </div>
            <div className="flex flex-col items-end gap-2">
              <button onClick={() => updateBulletin(b.id, { pinned: !b.pinned })} className="px-2 py-1 border rounded flex items-center gap-2">
                <Pin className="w-4 h-4" />
                {b.pinned ? 'Unpin' : 'Pin'}
              </button>
              <button onClick={() => removeBulletin(b.id)} className="px-2 py-1 border rounded text-red-600 flex items-center gap-2">
                <Trash2 className="w-4 h-4" /> Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
