import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api, type Role, type User } from './api';

const ORDER: Role[] = ['viewer', 'operator', 'admin'];

export const useAuth = defineStore('auth', () => {
  const user = ref<User | null>(null);
  let restored = false;

  async function restore() {
    if (restored) return;
    try {
      user.value = (await api<{ data: User }>('/auth/me')).data;
    } catch {
      user.value = null;
    }
    restored = true;
  }

  async function login(username: string, password: string) {
    user.value = (await api<{ data: User }>('/auth/login', 'POST', { username, password })).data;
    restored = true;
  }

  async function logout() {
    await api('/auth/logout', 'POST');
    user.value = null;
  }

  /** Chỉ để ẩn/hiện nút; backend mới là nơi kiểm tra quyền. */
  const can = (minimum: Role) =>
    !!user.value && ORDER.indexOf(user.value.role) >= ORDER.indexOf(minimum);

  return { user, restore, login, logout, can };
});
