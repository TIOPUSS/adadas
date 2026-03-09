import { X } from 'lucide-react';

interface AvatarModalProps {
    isOpen: boolean;
    onClose: () => void;
    imageUrl: string;
    name: string;
}

export function AvatarModal({ isOpen, onClose, imageUrl, name }: AvatarModalProps) {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/90 backdrop-blur-sm animate-in fade-in duration-200" onClick={onClose}>
            <button
                onClick={onClose}
                className="absolute top-4 right-4 p-2 bg-white/10 hover:bg-white/20 rounded-full text-white transition-colors"
            >
                <X className="w-6 h-6" />
            </button>
            <div className="relative max-w-2xl w-full p-4" onClick={e => e.stopPropagation()}>
                <img
                    src={imageUrl}
                    alt={name}
                    className="w-full h-auto max-h-[80vh] object-contain rounded-lg shadow-2xl"
                />
                <h3 className="mt-4 text-center text-white text-xl font-medium">{name}</h3>
            </div>
        </div>
    );
}
