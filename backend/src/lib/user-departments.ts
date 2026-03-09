import { prisma } from './prisma';

export async function getUserDepartmentIds(userId: string): Promise<string[]> {
  const records = await prisma.userDepartment.findMany({
    where: { userId },
    select: { departmentId: true },
  });
  return records.map((r) => r.departmentId);
}

export async function getPrimaryDepartmentId(userId: string): Promise<string | null> {
  const primary = await prisma.userDepartment.findFirst({
    where: { userId, isPrimary: true },
    select: { departmentId: true },
  });
  if (primary) return primary.departmentId;

  const first = await prisma.userDepartment.findFirst({
    where: { userId },
    select: { departmentId: true },
    orderBy: { createdAt: 'asc' },
  });
  return first?.departmentId || null;
}

export async function addUserToDepartment(
  userId: string,
  departmentId: string,
  isPrimary = false,
): Promise<void> {
  await prisma.userDepartment.upsert({
    where: { userId_departmentId: { userId, departmentId } },
    create: { userId, departmentId, isPrimary },
    update: { isPrimary },
  });
}

export async function removeUserFromDepartment(
  userId: string,
  departmentId: string,
): Promise<void> {
  await prisma.userDepartment.deleteMany({
    where: { userId, departmentId },
  });
}

export async function setUserDepartments(
  userId: string,
  departmentIds: string[],
  primaryDepartmentId?: string | null,
): Promise<void> {
  await prisma.userDepartment.deleteMany({ where: { userId } });

  if (departmentIds.length === 0) {
    await (prisma.user as any).update({
      where: { id: userId },
      data: { departmentId: null },
    });
    return;
  }

  const primary = primaryDepartmentId && departmentIds.includes(primaryDepartmentId)
    ? primaryDepartmentId
    : departmentIds[0];

  for (const deptId of departmentIds) {
    await prisma.userDepartment.create({
      data: {
        userId,
        departmentId: deptId,
        isPrimary: deptId === primary,
      },
    });
  }

  await (prisma.user as any).update({
    where: { id: userId },
    data: { departmentId: primary },
  });
}

export async function syncUserDepartmentFromLegacy(userId: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { departmentId: true },
  });
  if (!user?.departmentId) return;

  const existing = await prisma.userDepartment.findFirst({
    where: { userId },
  });
  if (existing) return;

  await prisma.userDepartment.create({
    data: {
      userId,
      departmentId: user.departmentId,
      isPrimary: true,
    },
  });
}
