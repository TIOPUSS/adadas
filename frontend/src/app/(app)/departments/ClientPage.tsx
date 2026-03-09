'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/layout/PageHeader';
import { Building2, Users, User, UserCog, Shield, MessageCircle, ChevronDown, ChevronUp } from 'lucide-react';
import { getAuthHeaders, getUserRole } from '@/lib/auth';

interface DepartmentUser {
  id: string;
  name: string;
  role: string;
  status: string;
}

interface Department {
  id: string;
  name: string;
  color: string;
  _count: { users: number; contacts: number };
  users: DepartmentUser[];
}

const colorMap: Record<string, string> = {
  blue: 'bg-blue-500',
  green: 'bg-emerald-500',
  purple: 'bg-violet-500',
  orange: 'bg-orange-500',
  cyan: 'bg-cyan-500',
};

function getInitials(name: string) {
  return name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export default function DepartmentsPage() {
  const router = useRouter();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState<string>('');
  const [expandedDepts, setExpandedDepts] = useState<Set<string>>(new Set());

  useEffect(() => {
    const role = getUserRole() || '';
    setUserRole(role);
    if (role !== 'ADMIN') {
      router.push('/dashboard');
      return;
    }

    fetch('/api/departments/visible', {
      headers: { ...getAuthHeaders() },
    })
      .then((res) => res.json())
      .then((data) => {
        setDepartments(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [router]);

  const toggleExpanded = (id: string) => {
    setExpandedDepts((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const totalMembers = departments.reduce((sum, d) => sum + d._count.users, 0);
  const totalContacts = departments.reduce((sum, d) => sum + d._count.contacts, 0);

  if (loading) {
    return (
      <div className="flex-1 overflow-y-auto bg-background text-foreground">
          <PageHeader
            title="Departamentos"
            subtitle="Gestão de departamentos da organização"
            icon={Building2}
            iconColor="text-blue-500"
            iconBg="bg-blue-500/10"
            badge={userRole}
          />
          <div className="p-4 md:p-8 flex items-center justify-center min-h-[60vh]">
            <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
          </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-background text-foreground">
        <PageHeader
          title="Departamentos"
          subtitle="Gestão de departamentos da organização"
          icon={Building2}
          iconColor="text-blue-500"
          iconBg="bg-blue-500/10"
          badge={userRole}
        />
        <div className="p-4 md:p-8 space-y-6 pb-20 md:pb-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="glass-card rounded-2xl p-5 flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center">
                <Building2 className="w-5 h-5 text-blue-500" />
              </div>
              <div>
                <p className="text-2xl font-bold">{departments.length}</p>
                <p className="text-xs text-foreground/50">Total departamentos</p>
              </div>
            </div>
            <div className="glass-card rounded-2xl p-5 flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center">
                <Users className="w-5 h-5 text-emerald-500" />
              </div>
              <div>
                <p className="text-2xl font-bold">{totalMembers}</p>
                <p className="text-xs text-foreground/50">Total membros</p>
              </div>
            </div>
            <div className="glass-card rounded-2xl p-5 flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-violet-500/10 flex items-center justify-center">
                <MessageCircle className="w-5 h-5 text-violet-500" />
              </div>
              <div>
                <p className="text-2xl font-bold">{totalContacts}</p>
                <p className="text-xs text-foreground/50">Total contatos</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {departments.map((dept) => {
              const isExpanded = expandedDepts.has(dept.id);
              const visibleUsers = isExpanded ? dept.users : dept.users.slice(0, 5);
              const hasMore = dept.users.length > 5;
              const dotColor = colorMap[dept.color] || 'bg-gray-500';

              return (
                <div key={dept.id} className="glass-card rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`w-3 h-3 rounded-full ${dotColor}`} />
                      <h3 className="font-semibold text-lg">{dept.name}</h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-foreground/5 text-foreground/70">
                        <Users className="w-3.5 h-3.5" />
                        {dept._count.users}
                      </span>
                      <span className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-foreground/5 text-foreground/70">
                        <MessageCircle className="w-3.5 h-3.5" />
                        {dept._count.contacts}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {visibleUsers.map((user) => (
                      <div key={user.id} className="flex items-center gap-3 p-2.5 rounded-xl bg-foreground/[0.03] hover:bg-foreground/[0.06] transition-colors">
                        <div className="w-8 h-8 rounded-full bg-foreground/10 flex items-center justify-center text-xs font-semibold">
                          {getInitials(user.name)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{user.name}</p>
                        </div>
                        <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-foreground/5">
                          {user.role === 'MANAGER' ? (
                            <>
                              <Shield className="w-3 h-3" />
                              Supervisor
                            </>
                          ) : (
                            <>
                              <UserCog className="w-3 h-3" />
                              Analista
                            </>
                          )}
                        </span>
                        <div className={`w-2 h-2 rounded-full ${user.status === 'Online' ? 'bg-emerald-500' : 'bg-foreground/20'}`} />
                      </div>
                    ))}
                  </div>

                  {hasMore && (
                    <button
                      onClick={() => toggleExpanded(dept.id)}
                      className="flex items-center gap-1 text-xs text-foreground/50 hover:text-foreground/80 transition-colors mx-auto"
                    >
                      {isExpanded ? (
                        <>
                          <ChevronUp className="w-4 h-4" />
                          Ver menos
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-4 h-4" />
                          Ver mais ({dept.users.length - 5})
                        </>
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
    </div>
  );
}
