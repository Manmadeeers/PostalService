import { useEffect, useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { Feedback } from "../components/Feedback";
import { FormField } from "../components/FormField";
import { SelectField } from "../components/SelectField";
import { TextAreaField } from "../components/TextAreaField";
import { getErrorMessage } from "../lib/api";
import { AppLink } from "../lib/navigation";
import type {
  ClientPostOffice,
  PaymentMethod,
  PostalItemDetail,
  PostalItemDraft,
  PostalItemQuote,
  PostalItemType,
} from "./types";
import { useI18n } from "../i18n/I18nContext";
import { PostalItemConfirmationDialog } from "./PostalItemConfirmationDialog";

interface FormState {
  itemTypeId: string;
  originOfficeId: string;
  destinationOfficeId: string;
  weightGrams: string;
  declaredValue: string;
  paymentMethod: PaymentMethod;
  recipientFullName: string;
  recipientEmail: string;
  recipientAddress: string;
  recipientPhone: string;
}

const EMPTY_FORM: FormState = {
  itemTypeId: "",
  originOfficeId: "",
  destinationOfficeId: "",
  weightGrams: "",
  declaredValue: "0.00",
  paymentMethod: "cash",
  recipientFullName: "",
  recipientEmail: "",
  recipientAddress: "",
  recipientPhone: "",
};

export function CreatePostalItemForm({
  request,
  senderReady,
  onCreated,
}: {
  request<T>(path: string, init?: RequestInit): Promise<T>;
  senderReady: boolean;
  onCreated(detail: PostalItemDetail): void;
}) {
  const { t } = useI18n();
  const [types, setTypes] = useState<PostalItemType[]>([]);
  const [offices, setOffices] = useState<ClientPostOffice[]>([]);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<{
    input: PostalItemDraft & { originOfficeId: string };
    quote: PostalItemQuote;
  } | null>(null);

  useEffect(() => {
    const loadReferences = async () => {
      setLoading(true);
      setError("");
      try {
        const [typeResult, officeResult] = await Promise.all([
          request<{ types: PostalItemType[] }>("/postal-items/types"),
          request<{ offices: ClientPostOffice[] }>("/post-offices"),
        ]);
        setTypes(typeResult.types);
        setOffices(officeResult.offices);
        setForm((current) => ({
          ...current,
          itemTypeId: current.itemTypeId || typeResult.types[0]?.id || "",
          originOfficeId:
            current.originOfficeId || officeResult.offices[0]?.id || "",
          destinationOfficeId:
            current.destinationOfficeId ||
            officeResult.offices[1]?.id ||
            officeResult.offices[0]?.id ||
            "",
        }));
      } catch (caught) {
        setError(t(getErrorMessage(caught)));
      } finally {
        setLoading(false);
      }
    };
    void loadReferences();
  }, [request]);

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting || pending || !senderReady) return;
    setError("");
    const weightGrams = Number(form.weightGrams);
    const declaredValue = Number(form.declaredValue);
    if (!Number.isInteger(weightGrams) || weightGrams <= 0) {
      setError(t("Weight must be a positive whole number of grams."));
      return;
    }
    if (!Number.isFinite(declaredValue) || declaredValue < 0) {
      setError(t("Declared value must be zero or greater."));
      return;
    }

    const input = {
      itemTypeId: form.itemTypeId,
      originOfficeId: form.originOfficeId,
      destinationOfficeId: form.destinationOfficeId,
      weightGrams,
      declaredValue,
      paymentMethod: form.paymentMethod,
      recipient: {
        fullName: form.recipientFullName,
        email: form.recipientEmail.trim() || null,
        address: form.recipientAddress,
        phone: form.recipientPhone.trim() || null,
      },
    };
    setSubmitting(true);
    try {
      const quote = await request<PostalItemQuote>("/postal-items/quote", {
        method: "POST",
        body: JSON.stringify(input),
      });
      setPending({ input, quote });
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setSubmitting(false);
    }
  };

  const confirm = async () => {
    if (!pending || submitting) return;
    setSubmitting(true);
    try {
      const detail = await request<PostalItemDetail>("/postal-items", {
        method: "POST",
        body: JSON.stringify({
          ...pending.input,
          confirmedQuote: pending.quote,
        }),
      });
      setForm((current) => ({
        ...EMPTY_FORM,
        itemTypeId: current.itemTypeId,
        originOfficeId: current.originOfficeId,
        destinationOfficeId: current.destinationOfficeId,
        paymentMethod: current.paymentMethod,
      }));
      onCreated(detail);
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setPending(null);
      setSubmitting(false);
    }
  };

  const selectedType = types.find((type) => type.id === form.itemTypeId);
  const unavailable = types.length === 0 || offices.length === 0;

  return (
    <section
      className="postal-panel"
      aria-labelledby="create-postal-item-title"
    >
      <header className="postal-section-heading">
        <div>
          <span className="form-eyebrow">{t("New item")}</span>
          <h2 id="create-postal-item-title">{t("Create a postal item")}</h2>
          <p>{t("Enter recipient, route, item, and payment details.")}</p>
        </div>
      </header>

      {!senderReady && (
        <Feedback tone="info">
          {t("Add your full name in")}{" "}
          <AppLink to="/account">{t("account settings")}</AppLink>{" "}
          {t("before creating a postal item.")}
        </Feedback>
      )}
      {error && <Feedback tone="error">{error}</Feedback>}
      {loading && (
        <div className="large-loader" aria-label={t("Loading item options")} />
      )}

      {!loading && unavailable && !error && (
        <Feedback tone="info">
          {t(
            "Postal item types and post offices must be configured before an item can be created.",
          )}
        </Feedback>
      )}

      {!loading && !unavailable && (
        <form className="postal-create-form" onSubmit={submit}>
          <fieldset disabled={submitting || Boolean(pending)}>
            <legend>{t("Item")}</legend>
            <div className="postal-form-grid">
              <SelectField
                label="Item type"
                value={form.itemTypeId}
                hint={selectedType?.description ?? undefined}
                onChange={(event) => setField("itemTypeId", event.target.value)}
                required
              >
                {types.map((type) => (
                  <option value={type.id} key={type.id}>
                    {t(type.name)}
                  </option>
                ))}
              </SelectField>
              <FormField
                label="Weight in grams"
                type="number"
                min="1"
                max="2147483647"
                step="1"
                inputMode="numeric"
                value={form.weightGrams}
                onChange={(event) =>
                  setField("weightGrams", event.target.value)
                }
                required
              />
              <FormField
                label="Declared value"
                type="number"
                min="0"
                max="9999999999.99"
                step="0.01"
                inputMode="decimal"
                value={form.declaredValue}
                onChange={(event) =>
                  setField("declaredValue", event.target.value)
                }
                required
              />
              <SelectField
                label="Payment method"
                value={form.paymentMethod}
                onChange={(event) =>
                  setField("paymentMethod", event.target.value as PaymentMethod)
                }
                required
              >
                <option value="cash">{t("Cash")}</option>
                <option value="card">{t("Card")}</option>
              </SelectField>
            </div>
          </fieldset>

          <fieldset disabled={submitting || Boolean(pending)}>
            <legend>{t("Route")}</legend>
            <div className="postal-form-grid postal-form-grid-two">
              <SelectField
                label="Origin post office"
                value={form.originOfficeId}
                onChange={(event) =>
                  setField("originOfficeId", event.target.value)
                }
                required
              >
                {offices.map((office) => (
                  <option value={office.id} key={office.id}>
                    {office.postIndex} — {office.city ? `${office.city}, ` : ""}
                    {office.address}
                  </option>
                ))}
              </SelectField>
              <SelectField
                label="Destination post office"
                value={form.destinationOfficeId}
                onChange={(event) =>
                  setField("destinationOfficeId", event.target.value)
                }
                required
              >
                {offices.map((office) => (
                  <option value={office.id} key={office.id}>
                    {office.postIndex} — {office.city ? `${office.city}, ` : ""}
                    {office.address}
                  </option>
                ))}
              </SelectField>
            </div>
          </fieldset>

          <fieldset disabled={submitting || Boolean(pending)}>
            <legend>{t("Recipient")}</legend>
            <div className="postal-form-grid postal-recipient-grid">
              <FormField
                label="Full name"
                icon="user"
                maxLength={200}
                autoComplete="name"
                value={form.recipientFullName}
                onChange={(event) =>
                  setField("recipientFullName", event.target.value)
                }
                required
              />
              <FormField
                label="Email address"
                icon="mail"
                type="email"
                autoComplete="email"
                value={form.recipientEmail}
                onChange={(event) =>
                  setField("recipientEmail", event.target.value)
                }
                hint="Optional. The recipient can see the item in their account and get an email when it arrives."
              />
              <FormField
                label="Phone number"
                icon="phone"
                type="tel"
                minLength={3}
                maxLength={32}
                autoComplete="tel"
                value={form.recipientPhone}
                onChange={(event) =>
                  setField("recipientPhone", event.target.value)
                }
                hint="Optional"
              />
              <TextAreaField
                className="postal-address-field"
                label="Recipient address"
                icon="location"
                maxLength={500}
                rows={3}
                autoComplete="street-address"
                value={form.recipientAddress}
                onChange={(event) =>
                  setField("recipientAddress", event.target.value)
                }
                required
              />
            </div>
          </fieldset>

          <div className="postal-create-actions">
            <Button
              type="submit"
              loading={submitting && !pending}
              disabled={!senderReady || Boolean(pending)}
            >
              {t("Create postal item")}
            </Button>
          </div>
        </form>
      )}
      {pending && (
        <PostalItemConfirmationDialog
          quote={pending.quote}
          submitting={submitting}
          onConfirm={() => void confirm()}
          onDiscard={() => setPending(null)}
        />
      )}
    </section>
  );
}
