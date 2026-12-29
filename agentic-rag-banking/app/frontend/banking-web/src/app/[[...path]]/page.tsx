import BankingWorkspace from "../workspace";

// Authentication and browser-held session restoration belong to the client boundary.
// The server layout owns the document, metadata, and static assets.
export default function Page() {
  return <BankingWorkspace />;
}
