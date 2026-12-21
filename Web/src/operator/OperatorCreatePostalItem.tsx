import { useEffect, useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { Feedback } from "../components/Feedback";
import { FormField } from "../components/FormField";
import { SelectField } from "../components/SelectField";
import { TextAreaField } from "../components/TextAreaField";
import { useI18n } from "../i18n/I18nContext";
import { getErrorMessage } from "../lib/api";
import type {
  ClientPostOffice,
  PaymentMethod,
  PostalItemDraft,
  PostalItemQuote,
  PostalItemType,
} from "../postal-items/types";
import { formatDateTime } from "../postal-items/types";
import { PostalItemConfirmationDialog } from "../postal-items/PostalItemConfirmationDialog";
import type { OperatorPostalItemDetail } from "./types";

interface FormState {
  senderEmail: string;
  itemTypeId: string;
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
  senderEmail: "",
  itemTypeId: "",
  destinationOfficeId: "",
  weightGrams: "",
  declaredValue: "0.00",
  paymentMethod: "cash",
  recipientFullName: "",
  recipientEmail: "",
  recipientAddress: "",
  recipientPhone: "",
};

export function OperatorCreatePostalItem({
  officeId,
  request,
  onCreated,
}: {
  officeId: string;
  request<T>(path: string, init?: RequestInit): Promise<T>;
  onCreated(detail: OperatorPostalItemDetail): void;
}) {
  const { language, t } = useI18n();
  const [types, setTypes] = useState<PostalItemType[]>([]);
  const [offices, setOffices] = useState<ClientPostOffice[]>([]);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState<{
    input: PostalItemDraft & { senderEmail: string };
    quote: PostalItemQuote;
  } | null>(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const [typeResult, officeResult] = await Promise.all([
          request<{ types: PostalItemType[] }>("/operator/postal-item-types"),
          request<{ offices: ClientPostOffice[] }>("/operator/post-offices"),
        ]);
        const destinations = officeResult.offices.filter(
          (office) => office.id !== officeId,
        );
        setTypes(typeResult.types);
        setOffices(destinations);
        setForm((current) => ({
          ...current,
          itemTypeId: current.itemTypeId || typeResult.types[0]?.id || "",
          destinationOfficeId:
            current.destinationOfficeId || destinations[0]?.id || "",
        }));
      } catch (caught) {
        setError(t(getErrorMessage(caught)));
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [officeId, request, t]);

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting || pending) return;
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
    setSubmitting(true);
    setError("");
    setMessage("");
    const input = {
      senderEmail: form.senderEmail,
      itemTypeId: form.itemTypeId,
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
    try {
      const quote = await request<PostalItemQuote>(
        "/operator/postal-items/quote",
        {
          method: "POST",
          body: JSON.stringify(input),
        },
      );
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
      const detail = await request<OperatorPostalItemDetail>(
        "/operator/postal-items",
        {
          method: "POST",
          body: JSON.stringify({
            ...pending.input,
            confirmedQuote: pending.quote,
          }),
        },
      );
      setForm((current) => ({
        ...EMPTY_FORM,
        itemTypeId: current.itemTypeId,
        destinationOfficeId: current.destinationOfficeId,
        paymentMethod: current.paymentMethod,
      }));
      const assignment = detail.item.carrierAssignment;
      setMessage(
        assignment
          ? t(
              "Postal item {trackingNumber} was created. Carrier: {contractor}, flight {flightNumber}. Shipping cost: {shippingCost}. Estimated delivery: {estimatedDelivery}.",
              {
                trackingNumber: detail.item.trackingNumber,
                contractor: assignment.organizationName ?? t("Contractor"),
                flightNumber: assignment.flightNumber,
                shippingCost: assignment.shippingCost,
                estimatedDelivery: formatDateTime(
                  assignment.estimatedDeliveryAt,
                  language,
                ),
              },
            )
          : t("Postal item {trackingNumber} was created.", {
              trackingNumber: detail.item.trackingNumber,
            }),
      );
      onCreated(detail);
    } catch (caught) {
      setError(t(getErrorMessage(caught)));
    } finally {
      setPending(null);
      setSubmitting(false);
    }
  };

  return (
    <section className="postal-panel operator-create-panel">
      <header className="postal-section-heading">
        <div>
          <span className="form-eyebrow">{t("Register for a client")}</span>
          <h2>{t("Create a postal item")}</h2>
          <p>
            {t(
              "Register an item for an existing verified client. The assigned office is used as the origin.",
            )}
          </p>
        </div>
      </header>
      {error && <Feedback tone="error">{error}</Feedback>}
      {message && <Feedback tone="success">{message}</Feedback>}
      {loading ? (
        <div className="large-loader" />
      ) : (
        <form className="postal-create-form" onSubmit={submit}>
          <fieldset disabled={submitting || Boolean(pending)}>
            <legend>{t("Sender and item")}</legend>
            <div className="postal-form-grid">
              <FormField
                label="Sender email"
                type="email"
                value={form.senderEmail}
                onChange={(event) =>
                  setField("senderEmail", event.target.value)
                }
                required
              />
              <SelectField
                label="Item type"
                value={form.itemTypeId}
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
                step="1"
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
                step="0.01"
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
              >
                <option value="cash">{t("Cash")}</option>
                <option value="card">{t("Card")}</option>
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
                value={form.recipientFullName}
                onChange={(event) =>
                  setField("recipientFullName", event.target.value)
                }
                required
              />
              <FormField
                label="Email address"
                type="email"
                value={form.recipientEmail}
                onChange={(event) =>
                  setField("recipientEmail", event.target.value)
                }
                placeholder="Optional"
              />
              <FormField
                label="Phone number"
                type="tel"
                value={form.recipientPhone}
                onChange={(event) =>
                  setField("recipientPhone", event.target.value)
                }
                placeholder="Optional"
              />
              <TextAreaField
                label="Recipient address"
                value={form.recipientAddress}
                onChange={(event) =>
                  setField("recipientAddress", event.target.value)
                }
                required
              />
            </div>
          </fieldset>
          <Button
            type="submit"
            loading={submitting && !pending}
            disabled={!types.length || !offices.length || Boolean(pending)}
          >
            {t("Create a postal item")}
          </Button>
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
