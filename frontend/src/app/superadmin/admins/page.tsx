'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Users, Plus, Edit, Trash2, Power, Loader2, Eye, EyeOff, X } from 'lucide-react';
import { superadminFetch, isSuperAdminAuthenticated } from '@/lib/superadmin-auth';
import SuperAdminHeader from '@/components/superadmin/SuperAdminHeader';

interface SuperAdmin {
    id: string;
    name: string;
    email: string;
    active: boolean;
    createdAt: string;
    updatedAt?: string;
}

interface FormData {
    name: string;
    email: string;
    password: string;
}

export default function SuperAdminsPage() {
    const [admins, setAdmins] = useState<SuperAdmin[]>([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingAdmin, setEditingAdmin] = useState<SuperAdmin | null>(null);
    const [form, setForm] = useState<FormData>({ name: '', email: '', password: '' });
    const [showPassword, setShowPassword] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [actionLoading, setActionLoading] = useState<string | null>(null);

    useEffect(() => {
        if (!isSuperAdminAuthenticated()) {
            window.location.href = '/superadmin/login';
        }
    }, []);

    const loadAdmins = useCallback(async () => {
        setLoading(true);
        try {
            const res = await superadminFetch('/api/superadmin/super-admins');
            if (res.ok) {
                const data = await res.json();
                setAdmins(data);
            }
        } catch {
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { loadAdmins(); }, [loadAdmins]);

    const openCreateModal = () => {
        setEditingAdmin(null);
        setForm({ name: '', email: '', password: '' });
        setError('');
        setShowPassword(false);
        setShowModal(true);
    };

    const openEditModal = (admin: SuperAdmin) => {
        setEditingAdmin(admin);
        setForm({ name: admin.name, email: admin.email, password: '' });
        setError('');
        setShowPassword(false);
        setShowModal(true);
    };

    const handleSave = async () => {
        setError('');
        if (!form.name.trim() || !form.email.trim()) {
            setError('Nome e email são obrigatórios');
            return;
        }
        if (!editingAdmin && !form.password) {
            setError('Senha é obrigatória para novo admin');
            return;
        }
        if (form.password && form.password.length < 8) {
            setError('Senha deve ter no mínimo 8 caracteres');
            return;
        }

        setSaving(true);
        try {
            const body: any = { name: form.name.trim(), email: form.email.trim() };
            if (form.password) body.password = form.password;

            const url = editingAdmin
                ? `/api/superadmin/super-admins/${editingAdmin.id}`
                : '/api/superadmin/super-admins';
            const method = editingAdmin ? 'PATCH' : 'POST';

            const res = await superadminFetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });

            if (res.ok) {
                setShowModal(false);
                loadAdmins();
            } else {
                const err = await res.json().catch(() => ({}));
                setError(err.error || 'Erro ao salvar');
            }
        } catch {
            setError('Erro de conexão');
        } finally {
            setSaving(false);
        }
    };

    const handleToggleActive = async (admin: SuperAdmin) => {
        setActionLoading(admin.id);
        try {
            const res = await superadminFetch(`/api/superadmin/super-admins/${admin.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ active: !admin.active }),
            });
            if (res.ok) {
                loadAdmins();
            } else {
                const err = await res.json().catch(() => ({}));
                alert(err.error || 'Erro ao alterar status');
            }
        } catch {
            alert('Erro de conexão');
        } finally {
            setActionLoading(null);
        }
    };

    const handleDelete = async (admin: SuperAdmin) => {
        if (!confirm(`Tem certeza que deseja excluir o admin "${admin.name}"? Esta ação não pode ser desfeita.`)) return;

        setActionLoading(admin.id);
        try {
            const res = await superadminFetch(`/api/superadmin/super-admins/${admin.id}`, {
                method: 'DELETE',
            });
            if (res.ok) {
                loadAdmins();
            } else {
                const err = await res.json().catch(() => ({}));
                alert(err.error || 'Erro ao excluir');
            }
        } catch {
            alert('Erro de conexão');
        } finally {
            setActionLoading(null);
        }
    };

    return (
        <>
            <SuperAdminHeader />
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
                <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#2563EB]/10 flex items-center justify-center">
                            <Users className="w-5 h-5 text-[#2563EB]" />
                        </div>
                        <div>
                            <h1 data-testid="text-page-title" className="text-xl font-bold text-gray-900 dark:text-white">Super Admins</h1>
                            <p className="text-sm text-gray-500 dark:text-gray-400">Gerencie os administradores da plataforma</p>
                        </div>
                    </div>
                    <button
                        data-testid="button-create-admin"
                        onClick={openCreateModal}
                        className="flex items-center gap-2 px-4 py-2 bg-[#2563EB] text-white rounded-lg text-sm font-medium hover:bg-[#1d4ed8] transition-colors"
                    >
                        <Plus className="w-4 h-4" />
                        Novo Admin
                    </button>
                </div>

                {loading ? (
                    <div className="flex items-center justify-center py-20">
                        <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
                    </div>
                ) : admins.length === 0 ? (
                    <div className="text-center py-20 text-gray-500 dark:text-gray-400">
                        Nenhum super admin encontrado
                    </div>
                ) : (
                    <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden">
                        <table className="w-full">
                            <thead>
                                <tr className="border-b border-gray-200 dark:border-gray-800">
                                    <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Nome</th>
                                    <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Email</th>
                                    <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Status</th>
                                    <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Criado em</th>
                                    <th className="text-right px-6 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
                                {admins.map((admin) => (
                                    <tr key={admin.id} data-testid={`row-admin-${admin.id}`} className="hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                                        <td className="px-6 py-4">
                                            <span data-testid={`text-name-${admin.id}`} className="text-sm font-medium text-gray-900 dark:text-white">{admin.name}</span>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span data-testid={`text-email-${admin.id}`} className="text-sm text-gray-600 dark:text-gray-400">{admin.email}</span>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span
                                                data-testid={`status-admin-${admin.id}`}
                                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                                    admin.active
                                                        ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400'
                                                        : 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400'
                                                }`}
                                            >
                                                {admin.active ? 'Ativo' : 'Inativo'}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className="text-sm text-gray-500 dark:text-gray-400">
                                                {new Date(admin.createdAt).toLocaleDateString('pt-BR')}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center justify-end gap-1">
                                                <button
                                                    data-testid={`button-edit-${admin.id}`}
                                                    onClick={() => openEditModal(admin)}
                                                    className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                                                    title="Editar"
                                                >
                                                    <Edit className="w-4 h-4" />
                                                </button>
                                                <button
                                                    data-testid={`button-toggle-${admin.id}`}
                                                    onClick={() => handleToggleActive(admin)}
                                                    disabled={actionLoading === admin.id}
                                                    className={`p-2 rounded-lg transition-colors ${
                                                        admin.active
                                                            ? 'text-orange-500 hover:bg-orange-50 dark:hover:bg-orange-900/20'
                                                            : 'text-green-500 hover:bg-green-50 dark:hover:bg-green-900/20'
                                                    }`}
                                                    title={admin.active ? 'Desativar' : 'Ativar'}
                                                >
                                                    {actionLoading === admin.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Power className="w-4 h-4" />}
                                                </button>
                                                <button
                                                    data-testid={`button-delete-${admin.id}`}
                                                    onClick={() => handleDelete(admin)}
                                                    disabled={actionLoading === admin.id}
                                                    className="p-2 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                                                    title="Excluir"
                                                >
                                                    {actionLoading === admin.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {showModal && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                        <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-xl w-full max-w-md border border-gray-200 dark:border-gray-800">
                            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-800">
                                <h2 data-testid="text-modal-title" className="text-lg font-semibold text-gray-900 dark:text-white">
                                    {editingAdmin ? 'Editar Super Admin' : 'Novo Super Admin'}
                                </h2>
                                <button data-testid="button-close-modal" onClick={() => setShowModal(false)} className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
                                    <X className="w-5 h-5 text-gray-500" />
                                </button>
                            </div>
                            <div className="px-6 py-4 space-y-4">
                                {error && (
                                    <div data-testid="text-form-error" className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 px-3 py-2 rounded-lg">
                                        {error}
                                    </div>
                                )}
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Nome</label>
                                    <input
                                        data-testid="input-name"
                                        type="text"
                                        value={form.name}
                                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-[#2563EB] focus:border-transparent outline-none"
                                        placeholder="Nome completo"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Email</label>
                                    <input
                                        data-testid="input-email"
                                        type="email"
                                        value={form.email}
                                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                                        className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-[#2563EB] focus:border-transparent outline-none"
                                        placeholder="admin@exemplo.com"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                                        {editingAdmin ? 'Nova Senha (deixe em branco para manter)' : 'Senha'}
                                    </label>
                                    <div className="relative">
                                        <input
                                            data-testid="input-password"
                                            type={showPassword ? 'text' : 'password'}
                                            value={form.password}
                                            onChange={(e) => setForm({ ...form, password: e.target.value })}
                                            className="w-full px-3 py-2 pr-10 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-[#2563EB] focus:border-transparent outline-none"
                                            placeholder="Mínimo 8 caracteres"
                                        />
                                        <button
                                            data-testid="button-toggle-password"
                                            type="button"
                                            onClick={() => setShowPassword(!showPassword)}
                                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
                                        >
                                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                        </button>
                                    </div>
                                </div>
                            </div>
                            <div className="flex justify-end gap-3 px-6 py-4 border-t border-gray-200 dark:border-gray-800">
                                <button
                                    data-testid="button-cancel"
                                    onClick={() => setShowModal(false)}
                                    className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors"
                                >
                                    Cancelar
                                </button>
                                <button
                                    data-testid="button-save"
                                    onClick={handleSave}
                                    disabled={saving}
                                    className="flex items-center gap-2 px-4 py-2 bg-[#2563EB] text-white rounded-lg text-sm font-medium hover:bg-[#1d4ed8] transition-colors disabled:opacity-50"
                                >
                                    {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                                    {editingAdmin ? 'Salvar' : 'Criar'}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </>
    );
}
