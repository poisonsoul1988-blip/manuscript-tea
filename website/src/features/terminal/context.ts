import { useOutletContext } from 'react-router'
export type TerminalContext = { openAuth: (mode: 'login' | 'register') => void }
export function useTerminal() { return useOutletContext<TerminalContext>() }
