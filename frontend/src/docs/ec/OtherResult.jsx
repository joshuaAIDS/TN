// Any other TNREGINET answer: the message plus the page screenshot (or its text).
export default function OtherResult({ result }) {
  return (
    <>
      <div className="dhint">{result.message}</div>
      {result.image ? (
        <img className="ecshot" src={"data:image/png;base64," + result.image} alt="TNREGINET result page" />
      ) : (
        <pre className="ectext">{result.text}</pre>
      )}
    </>
  );
}
