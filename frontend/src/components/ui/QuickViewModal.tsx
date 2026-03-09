"use client"

import React, { Fragment } from 'react';
import { Dialog, Transition } from '@headlessui/react';
import { X } from 'lucide-react';
import { ChatArea } from '@/components/layout/ChatArea';
import { Contact, Message } from '@/types/chat';

interface QuickViewModalProps {
    isOpen: boolean;
    onClose: () => void;
    contact: Contact | null;
    messages: Message[];
    onSendMessage: (text: string) => void;
    onToggleBot: () => void;
}

export function QuickViewModal({ isOpen, onClose, contact, messages, onSendMessage, onToggleBot }: QuickViewModalProps) {
    if (!contact) return null;

    return (
        <Transition.Root show={isOpen} as={Fragment}>
            <Dialog as="div" className="relative z-50" onClose={onClose}>
                <Transition.Child
                    as={Fragment}
                    enter="ease-out duration-300"
                    enterFrom="opacity-0"
                    enterTo="opacity-100"
                    leave="ease-in duration-200"
                    leaveFrom="opacity-100"
                    leaveTo="opacity-0"
                >
                    <div className="fixed inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-sm transition-opacity" />
                </Transition.Child>

                <div className="fixed inset-0 z-10 overflow-y-auto">
                    <div className="flex min-h-full items-center justify-center p-4 sm:p-6 lg:p-8">
                        <Transition.Child
                            as={Fragment}
                            enter="ease-out duration-300"
                            enterFrom="opacity-0 translate-y-4 sm:translate-y-0 sm:scale-95"
                            enterTo="opacity-100 translate-y-0 sm:scale-100"
                            leave="ease-in duration-200"
                            leaveFrom="opacity-100 translate-y-0 sm:scale-100"
                            leaveTo="opacity-0 translate-y-4 sm:translate-y-0 sm:scale-95"
                        >
                            <Dialog.Panel className="relative transform overflow-hidden rounded-2xl glass-card text-left shadow-2xl transition-all w-full max-w-6xl h-[85vh] flex flex-col">
                                <button
                                    onClick={onClose}
                                    className="absolute top-4 right-4 z-50 p-2 text-foreground/50 hover:text-foreground bg-foreground/5 hover:bg-foreground/10 rounded-full transition-all"
                                >
                                    <X className="w-5 h-5" />
                                </button>

                                <div className="flex-1 overflow-hidden rounded-t-2xl">
                                    <ChatArea
                                        contact={contact}
                                        messages={messages}
                                        onSendMessage={onSendMessage}
                                        onToggleBot={onToggleBot}
                                        onBack={onClose}
                                        onViewProfile={() => { }}
                                        onTransfer={() => { }}
                                    />
                                </div>

                                <div className="px-6 py-4 glass-header border-t border-foreground/5 flex justify-between items-center rounded-b-2xl">
                                    <p className="text-xs text-foreground/50 font-medium">
                                        Visualização Rápida
                                    </p>
                                    <div className="flex gap-3">
                                        <button
                                            onClick={onClose}
                                            className="px-4 py-2 rounded-xl text-sm font-medium text-foreground/60 hover:text-foreground hover:bg-foreground/5 transition-colors"
                                        >
                                            Fechar
                                        </button>
                                        <button className="px-4 py-2 rounded-xl bg-brand-gold text-white text-sm font-bold hover:bg-brand-gold/90 shadow-lg shadow-brand-gold/20 transition-all">
                                            Assumir Conversa
                                        </button>
                                    </div>
                                </div>
                            </Dialog.Panel>
                        </Transition.Child>
                    </div>
                </div>
            </Dialog>
        </Transition.Root>
    );
}
