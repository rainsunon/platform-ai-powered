import { useState, type FormEvent } from "react"
import { Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAuthStore } from "@/stores/auth-store"

export function GateView() {
  const signingIn = useAuthStore((state) => state.signingIn)
  const error = useAuthStore((state) => state.error)
  const login = useAuthStore((state) => state.login)
  const guest = useAuthStore((state) => state.guest)
  const [name, setName] = useState("")
  const [password, setPassword] = useState("")

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void login(name, password).catch(() => undefined)
  }

  return (
    <div className="flex h-full items-center justify-center bg-muted/40">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">RY-RAG</CardTitle>
          <CardDescription>
            Answers from your documents, with citations, and multi-step technical work.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="gate-name">Name</Label>
              <Input
                id="gate-name"
                name="name"
                autoComplete="username"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="gate-password">Password</Label>
              <Input
                id="gate-password"
                name="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
            {error !== null && (
              <p role="alert" className="text-destructive text-sm">
                {error}
              </p>
            )}
            <Button type="submit" disabled={signingIn}>
              {signingIn && <Loader2Icon className="animate-spin" />}
              Sign in
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={signingIn}
              onClick={() => void guest().catch(() => undefined)}
            >
              Continue as guest
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
