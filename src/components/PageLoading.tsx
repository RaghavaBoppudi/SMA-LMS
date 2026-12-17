/** Shown at once on a click, while the page's data loads. */
export default function PageLoading() {
  return (
    <div className="wrapc pageload" role="status" aria-label="Loading">
      <i style={{ width: "38%", height: 30 }} />
      <i style={{ width: "22%", height: 14 }} />
      <i style={{ height: 96, marginTop: 14 }} />
      <i style={{ height: 96 }} />
      <i style={{ height: 96 }} />
    </div>
  );
}

/** The same placeholder for a course section: app.css shows it in place of the section the moment another tab is clicked. */
export const TabLoading = () => (
  <div className="pageload tabload" role="status" aria-label="Loading">
    <i style={{ height: 96 }} />
    <i style={{ height: 96 }} />
    <i style={{ height: 96 }} />
  </div>
);
