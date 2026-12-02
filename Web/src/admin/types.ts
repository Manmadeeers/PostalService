import type { UserRole } from "../lib/api";

export interface AdminUser {
  id: string;
  email: string;
  emailVerified: boolean;
  role: UserRole;
  fullName: string | null;
  address: string | null;
  phone: string | null;
  officeId: string | null;
  officePostIndex: string | null;
  officeAddress: string | null;
  createdAt: string;
}

export interface PostOffice {
  id: string;
  postIndex: string;
  address: string;
  phone: string | null;
  city: string | null;
  isWarehouse: boolean;
  createdAt: string;
  updatedAt: string;
}

export const USER_ROLES: UserRole[] = [
  "client",
  "operator",
  "warehouse_operator",
  "support",
  "admin",
  "contractor",
];

export function roleLabel(role: UserRole) {
  if (role === "admin") return "Administrator";
  if (role === "support") return "Support specialist";
  if (role === "contractor") return "Contractor";
  if (role === "warehouse_operator") return "Warehouse operator";
  return role.charAt(0).toUpperCase() + role.slice(1);
}
