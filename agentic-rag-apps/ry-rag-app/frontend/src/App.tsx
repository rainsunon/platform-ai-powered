import { useEffect } from "react"

import { AppShell } from "@/components/app-shell"
import { GateView } from "@/components/gate-view"
import { useAuthStore } from "@/stores/auth-store"

export default function App() {
  const identity = useAuthStore((state) => state.identity)
  const booting = useAuthStore((state) => state.booting)
  const boot = useAuthStore((state) => state.boot)

  useEffect(() => {
    void boot()
  }, [boot])

  if (booting) {
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground text-sm">
        Loading RY-RAG…
      </div>
    )
  }

  return identity !== null ? <AppShell /> : <GateView />
}
