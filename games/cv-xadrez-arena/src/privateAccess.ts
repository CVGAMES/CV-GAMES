export function normalizeArenaProfileName(value: unknown): string {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('pt-BR');
}

export function canAccessArenaProfile(serializedProfile: string | null): boolean {
  // O CV GAMES mostra "Jogador" como perfil padrão quando ainda não existe nick salvo.
  if (!serializedProfile) return true;

  try {
    const profile = JSON.parse(serializedProfile) as { nickname?: unknown } | null;
    const nickname = normalizeArenaProfileName(profile?.nickname);
    return Array.from(nickname).length > 0 && Array.from(nickname).length <= 24;
  } catch {
    return false;
  }
}
