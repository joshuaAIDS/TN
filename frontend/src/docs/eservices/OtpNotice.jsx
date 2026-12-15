// Status line after the OTP was requested.
export default function OtpNotice({ who, r }) {
  return r.otp_confirmed === false ? (
    <>
      <span className="derr">eservices did not confirm that the OTP was sent to {who}.</span> Wait 2 to 3 minutes. If
      no SMS arrives, this number has probably reached the eservices limit of a few OTPs a day. Try again later or use
      another mobile number. An OTP from an earlier search, such as the Patta, works only for that search.
    </>
  ) : (
    <>
      {r.otp_message ? `eservices: “${r.otp_message}”. ` : ""}OTP requested for {who}. It can take 1 to 3 minutes to
      arrive; enter it within 5 minutes.
    </>
  );
}
