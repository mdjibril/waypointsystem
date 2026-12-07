"use client";

const VISA_COUNTRIES: readonly string[] = [
  "Australia",
  "Canada",
  "France",
  "Germany",
  "Ireland",
  "Italy",
  "Japan",
  "Netherlands",
  "New Zealand",
  "South Africa",
  "Spain",
  "Switzerland",
  "United Arab Emirates",
  "United Kingdom",
  "United States",
];

const OTHER_COUNTRY = "__other__";

interface VisaCountrySelectProps {
  value: string;
  onChange: (value: string) => void;
  className: string;
  required?: boolean;
}

export function VisaCountrySelect({ value, onChange, className, required = true }: VisaCountrySelectProps) {
  const isListedCountry = VISA_COUNTRIES.includes(value);
  const isOtherCountry = value === OTHER_COUNTRY || (value !== "" && !isListedCountry);

  return (
    <div className="space-y-2">
      <select
        required={required}
        value={isOtherCountry ? OTHER_COUNTRY : value}
        onChange={(event) => onChange(event.target.value)}
        aria-label="Visa destination country"
        className={className}
      >
        <option value="">Select a country...</option>
        {VISA_COUNTRIES.map((country) => (
          <option key={country} value={country}>{country}</option>
        ))}
        <option value={OTHER_COUNTRY}>Other country</option>
      </select>
      {isOtherCountry && (
        <input
          required
          value={value === OTHER_COUNTRY ? "" : value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Enter country name"
          aria-label="Enter destination country"
          className={className}
        />
      )}
    </div>
  );
}
