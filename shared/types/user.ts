// shared/types/user.ts

export interface User {
    id: string;
    name: string;
    email: string;
    role: 'admin' | 'employee';
    isActive: boolean;
}
