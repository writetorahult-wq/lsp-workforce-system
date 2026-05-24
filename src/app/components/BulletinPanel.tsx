import React from 'react';
import { useBulletins } from '../contexts/BulletinContext';
import { Bell } from 'lucide-react';
import { Link } from 'react-router-dom';

export const BulletinPanel: React.FC = () => {
  const { bulletins } = useBulletins();

  const top = bulletins.slice(0, 3);

  if (top.length === 0) return null;

  return (
    <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 rounded-md flex items-start gap-4">
      <div className="mt-0.5">
        <Bell className="w-6 h-6 text-yellow-700" />
      </div>
      <div className="flex-1">
        <div className="flex items-center justify-between">
          <div className="font-semibold text-yellow-900">Announcements</div>
          <Link to="/bulletins" className="text-sm text-yellow-800 underline">View all</Link>
        </div>

        <div className="mt-2 space-y-2">
          {top.map((b) => (
            <div key={b.id} className="text-sm text-yellow-900">
              <div className="font-medium">{b.title}</div>
              <div className="text-xs text-yellow-800 truncate">{b.message}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
