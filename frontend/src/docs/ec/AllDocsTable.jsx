// "All N documents in this EC" (collapsed list under the loan verdict).
export default function AllDocsTable({ all }) {
  return (
    <details>
      <summary>All {all.length} documents in this EC</summary>
      <table className="dtab">
        <tbody>
          <tr>
            <th>Doc no</th>
            <th>Date</th>
            <th>Type</th>
            <th>Kind</th>
          </tr>
          {all.map((e, i) => (
            <tr key={i}>
              <td>{e.docNo}</td>
              <td>{e.date}</td>
              <td>{e.nature}</td>
              <td>{e.kind}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
