import Link from "next/link";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6 text-center">
      <h1 className="mb-2 text-4xl font-bold tracking-tight">Flood Finder</h1>
      <p className="mb-8 max-w-md text-muted-foreground">
        Live flood monitoring for the Golden Beach neighborhood. View sensor
        status on the map or log in to the admin dashboard.
      </p>
      <div className="flex gap-4">
        <Link
          href="/map"
          className="inline-flex h-11 items-center rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          View Map
        </Link>
        <Link
          href="/login"
          className="inline-flex h-11 items-center rounded-md border border-input bg-background px-6 text-sm font-medium hover:bg-accent"
        >
          Admin Login
        </Link>
      </div>
    </main>
  );
}
