import Link from "next/link";

export default function NotFound() {
  return (
    <div className="signin">
      <div className="box">
        <h1>Page not found</h1>
        <p>It may have moved, or you may not have access to it.</p>
        <Link className="btn p mt2" href="/">Go home</Link>
      </div>
    </div>
  );
}
