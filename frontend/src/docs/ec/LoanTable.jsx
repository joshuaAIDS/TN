// The loans found in an EC, one row each.
export default function LoanTable({ loans }) {
  return (
    <table className="dtab ltab">
      <tbody>
        <tr>
          <th>Doc no</th>
          <th>Date</th>
          <th>Type</th>
          <th>Lender</th>
          <th>Amount</th>
          <th>Status</th>
        </tr>
        {loans.map((e, i) => (
          <tr key={i}>
            <td>{e.docNo}</td>
            <td>{e.date}</td>
            <td>{e.nature}</td>
            <td>{e.claimant}</td>
            <td>{e.amount}</td>
            <td className={e.cls}>{e.status}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
