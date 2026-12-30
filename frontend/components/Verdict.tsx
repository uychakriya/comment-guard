import Icon from "@/components/Icon";

type Flags = { is_toxic: boolean | number; is_spam: boolean | number; is_accusation?: boolean };

export default function Verdict({ result }: { result: Flags }) {
  const { is_toxic, is_spam, is_accusation } = result;
  return (
    <>
      {!!is_toxic && (
        <span className="verdict toxic">
          <Icon name="toxic" />
          {is_accusation ? "Scam" : "Toxic"}
        </span>
      )}
      {!!is_spam && (
        <span className="verdict spam">
          <Icon name="spam" />
          Spam
        </span>
      )}
      {!is_toxic && !is_spam && (
        <span className="verdict ok">
          <Icon name="ok" />
          Safe
        </span>
      )}
    </>
  );
}
