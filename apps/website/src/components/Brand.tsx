export function Brand() {
  return (
    <a className="brand" href="#top" aria-label="DISON home">
      <img
        src={`${import.meta.env.BASE_URL}wordmark.png`}
        alt="DISON by NEWLINES"
        width="800"
        height="245"
      />
    </a>
  );
}
