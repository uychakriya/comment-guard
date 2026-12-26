import type { ModelName } from "@/lib/api";

const MODELS: { value: ModelName; name: string }[] = [
  { value: "english", name: "English" },
  { value: "multilingual", name: "Khmer and other languages" },
];

type Props = {
  value: ModelName;
  onChange: (model: ModelName) => void;
  khmerText: boolean;
  disabled: boolean;
};

export default function ModelPicker({ value, onChange, khmerText, disabled }: Props) {
  return (
    <fieldset className="picker" disabled={disabled}>
      <legend>Comment language</legend>
      <div className="segments">
        {MODELS.map((model) => (
          <label key={model.value}>
            <input
              className="sr-only"
              type="radio"
              name="model"
              checked={value === model.value}
              onChange={() => onChange(model.value)}
            />
            {model.name}
          </label>
        ))}
      </div>
      {khmerText && value === "english" && (
        <p className="hint">This text has Khmer in it. Choose “Khmer and other languages”.</p>
      )}
    </fieldset>
  );
}
