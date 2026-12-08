const PLAYER_KEY = 'sge-player-id';
const ADMIN_KEY = 'sge-admin-unlocked';

export const getSelectedPlayerId = () => localStorage.getItem(PLAYER_KEY);
export const setSelectedPlayerId = (id: string | null) =>
  id ? localStorage.setItem(PLAYER_KEY, id) : localStorage.removeItem(PLAYER_KEY);

export const isAdminUnlocked = () => sessionStorage.getItem(ADMIN_KEY) === '1';
export const setAdminUnlocked = (v: boolean) =>
  v ? sessionStorage.setItem(ADMIN_KEY, '1') : sessionStorage.removeItem(ADMIN_KEY);
