"use client";
import { Fragment, useMemo, useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Mic,
  MicOff,
  X,
  Send,
  ShoppingBag,
  Sparkles,
  Trash2,
  MessageSquarePlus,
  Camera,
} from "lucide-react";
import { useCopilot } from "./copilot-context";
import { formatMoney } from "@/domain/money";
import { AssistantMessage } from "./assistant-message";
import { ActionActivity } from "./action-activity";
import { conversationActivity } from "./conversation-activity";
import { confirmationCopy } from "./confirmation-copy";
import { PhotoFinder } from "./photo-finder";
import { ShoppingDecisionCard } from "./shopping-decision-card";

export function DaleCopilotSidecar() {
  const c = useCopilot();
  const activity = useMemo(
    () => conversationActivity(c.messages, c.state?.receipts || []),
    [c.messages, c.state?.receipts],
  );
  const [input, setInput] = useState("");
  const [cartView, setCartView] = useState(false);
  const [photoView, setPhotoView] = useState(false);
  const displayedError =
    c.error ||
    (!c.isThinking && c.state?.turn?.status === "failed"
      ? c.state.turn.error ||
        "This request did not finish. Your conversation remains saved."
      : "");
  const draftOwner = c.state?.owner_id || null;
  const restoredOwner = useRef<string | null>(null);
  useEffect(() => {
    let active = true;
    const prevOwner = restoredOwner.current;
    queueMicrotask(() => {
      if (!active) return;
      let saved = "";
      try { if (draftOwner) saved = localStorage.getItem(`dale:draft:${draftOwner}`) || ""; } catch { /* Storage may be unavailable. */ }
      restoredOwner.current = draftOwner;
      setInput((current) =>
        prevOwner === null && draftOwner !== null && current.length > 0
          ? current
          : saved,
      );
    });
    return () => { active = false; };
  }, [draftOwner]);
  useEffect(() => {
    if (!draftOwner || restoredOwner.current !== draftOwner) return;
    try { localStorage.setItem(`dale:draft:${draftOwner}`, input); } catch { /* Keep the in-memory draft. */ }
  }, [draftOwner, input]);
  const feed = useRef<HTMLDivElement>(null);
  const historyHeight = useRef<number | null>(null);
  const followLatest = useRef(true);
  const lastScrolledMsg = useRef<string | null>(null);
  useEffect(() => {
    const element = feed.current;
    if (!element) return;
    const latest = c.messages.at(-1);
    if (!latest) return;
    if (historyHeight.current !== null) {
      element.scrollTop = element.scrollHeight - historyHeight.current;
      historyHeight.current = null;
      return;
    }
    if (latest.sender === "user") {
      element.scrollTop = element.scrollHeight;
      lastScrolledMsg.current = null;
    } else if (latest.sender === "assistant") {
      const msgEl = element.querySelector(
        `[data-message-id="${latest.id}"]`,
      ) as HTMLElement | null;
      if (msgEl) {
        if (lastScrolledMsg.current !== latest.id || (!c.isThinking && followLatest.current)) {
          lastScrolledMsg.current = latest.id;
          msgEl.scrollIntoView({ behavior: "smooth", block: "start" });
          if (!c.isThinking) {
            followLatest.current = false;
          }
        }
      }
    }
  }, [c.messages, c.isThinking]);
  const send = () => {
    if (!(input || c.voiceDraft).trim() || c.isThinking) return;
    followLatest.current = true;
    const text = input || c.voiceDraft;
    setPhotoView(false);
    setInput("");
    c.clearVoiceDraft();
    void c.sendMessage(text);
  };
  if (!c.isOpen)
    return (
      <button
        type="button"
        className="dale-copilot-launcher"
        aria-label="Open DALE assistant"
        onClick={() => {
          c.toggleOpen(true);
          void c.refresh();
        }}
      >
        <span className="dale-launcher-inner">
          <Sparkles size={18} /> Talk to DALE
        </span>
      </button>
    );
  return (
    <aside
      data-copilot-panel
      className="dale-copilot-sidecar"
      aria-label="DALE assistant"
      data-lenis-prevent="true"
    >
      <header className="dale-sidecar-header">
        <div>
          <strong>DALE</strong>
          <small style={{ display: "block" }}>
            {c.state?.inference?.provider === "gemini"
              ? "Powered by Gemini"
              : c.state?.inference?.provider === "self_hosted"
                ? "Powered by local AI"
                : "Your shopping assistant"}
          </small>
        </div>
        <div className="dale-header-actions">
          <button
            type="button"
            aria-label="Find products from a photo"
            title="Find products from a photo"
            aria-pressed={photoView}
            onClick={() => {
              setPhotoView((v) => !v);
              setCartView(false);
            }}
          >
            <Camera size={17} />
          </button>
          <button
            type="button"
            aria-label="New chat"
            title="New chat"
            disabled={c.isThinking}
            onClick={() => {
              setPhotoView(false);
              void c.newChat();
            }}
          >
            <MessageSquarePlus size={16} />
          </button>
          <button
            type="button"
            aria-label="Show server cart"
            onClick={() => {
              setPhotoView(false);
              setCartView((v) => !v);
            }}
          >
            <ShoppingBag size={16} />
            <span>{c.cart.length}</span>
          </button>
          <button
            type="button"
            aria-label="Close assistant"
            onClick={() => c.toggleOpen(false)}
          >
            <X size={17} />
          </button>
        </div>
      </header>
      <div
        ref={feed}
        onScroll={() => {
          const element = feed.current;
          if (element)
            followLatest.current =
              element.scrollHeight - element.scrollTop - element.clientHeight <
              72;
        }}
        className="dale-messages-feed"
        tabIndex={0}
        data-lenis-prevent="true"
        style={{ overflowY: "auto", flex: 1, minHeight: 0, position: "relative", scrollPaddingTop: 16 }}
      >
        {photoView ? (
          <PhotoFinder
            disabled={c.isThinking}
            onClose={() => setPhotoView(false)}
            onAsk={(message) => {
              setPhotoView(false);
              void c.sendMessage(message);
            }}
          />
        ) : cartView ? (
          <section>
            <h2>Your cart</h2>
            {c.cart.length === 0 ? (
              <p>Your server cart is empty.</p>
            ) : (
              c.cart.map((i) => (
                <div key={i.product.id} className="dale-cart-item">
                  <Link href={`/product/${i.product.id}`}>
                    {i.product.name}
                  </Link>
                  <p>
                    {i.quantity} × {formatMoney(i.product.price)}
                  </p>
                  <button
                    type="button"
                    aria-label={`Remove ${i.product.name}`}
                    onClick={() => c.removeFromCart(i.product.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))
            )}
            <Link href="/cart" onClick={() => c.toggleOpen(false)}>
              Review cart and checkout →
            </Link>
            <p>Prices and fulfillment are sandbox offers.</p>
          </section>
        ) : (
          <>
            {c.state?.conversation.hasEarlier && (
              <button
                type="button"
                disabled={c.isLoadingHistory}
                onClick={() => {
                  historyHeight.current = feed.current?.scrollHeight ?? null;
                  void c.loadEarlier();
                }}
              >
                {c.isLoadingHistory
                  ? "Loading earlier messages…"
                  : "Load earlier messages"}
              </button>
            )}
            {c.messages.length === 0 && (
              <div className="dale-editorial-welcome">
                <span className="dale-editorial-kicker">
                  A CONVERSATION, WELL CONSIDERED.
                </span>
                <h2>
                  What do you
                  <br />
                  <em>have in mind?</em>
                </h2>
                <p>
                  Find something special, explore the collection, or let DALE
                  take you there.
                </p>
                <button
                  type="button"
                  onClick={() => setPhotoView(true)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    margin: "20px 0",
                    padding: "12px 16px",
                    background: "transparent",
                    color: "inherit",
                    border: "1px solid #b7bba7",
                    cursor: "pointer",
                  }}
                >
                  <Camera size={17} /> Find from a photo
                </button>
                <small>
                  Purchases and submissions require your confirmation.
                </small>
              </div>
            )}
            {c.messages.map((m) => (
              <Fragment key={m.id}>
                <div
                  data-message-id={m.id}
                  className={`dale-msg-wrapper ${m.sender === "user" ? "user-side" : "assistant-side"}`}
                >
                  <div
                    className="dale-msg-bubble"
                    style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
                  >
                    {m.sender === "assistant" ? (
                      <AssistantMessage text={m.text} />
                    ) : (
                      m.text
                    )}
                  </div>
                </div>
                <ActionActivity receipts={activity.get(m.id)} />
              </Fragment>
            ))}
            {c.state?.decision && <ShoppingDecisionCard key={c.state.decision.id} decision={c.state.decision} refresh={c.refresh} close={() => c.toggleOpen(false)} />}
            {c.state?.catalog_match_status === "not_found" && (
              <p className="dale-task-status">
                No matching product was found under the requested identity and
                filters.
              </p>
            )}
            {c.state?.catalog_match_status === "choose_variant" && (
              <p className="dale-task-status">
                Matching variants — choose the exact product before adding it.
              </p>
            )}
            {c.state?.catalog_match_status === "semantic_candidates" && (
              <p className="dale-task-status">
                Search candidates — requested features need recorded evidence.
              </p>
            )}
            {c.state?.products.length ? (
              <section aria-label="Retrieved catalog products">
                {c.state.products.map((p) => (
                  <div className="dale-action-card" key={p.id}>
                    <Link href={`/product/${p.id}`}>{p.name}</Link>
                    <p>{formatMoney(p.price)} · Recorded sandbox offer</p>
                    <button type="button" onClick={() => c.addToCart(p)}>
                      Add to cart
                    </button>{" "}
                    <button
                      type="button"
                      onClick={() => c.openProductInNewTab(p)}
                    >
                      Open tab
                    </button>
                  </div>
                ))}
              </section>
            ) : null}
            {c.state?.confirmations
              .filter(
                (p) => (p.status === "pending" && !p.expired) || p.recoverable,
              )
              .map((p) => (
                <section
                  key={p.id}
                  className="dale-action-card"
                  aria-label="Customer confirmation"
                >
                  <strong>{confirmationCopy[p.kind].title}</strong>
                  <p>{p.summary}</p>
                  {p.kind === "checkout" && (
                    <Link href="/cart">
                      Review all item terms and approve checkout
                    </Link>
                  )}
                  <p>Expires {new Date(p.expiresAt).toLocaleTimeString()}</p>
                  {p.kind !== "checkout" && (
                    <button type="button" onClick={() => void c.confirm(p.id)}>
                      {confirmationCopy[p.kind].action}
                    </button>
                  )}{" "}
                  <button
                    type="button"
                    onClick={() => void c.confirm(p.id, true)}
                  >
                    Cancel
                  </button>
                </section>
              ))}
          </>
        )}
        {c.isThinking && (
          <div role="status" className="dale-task-status">
            {!c.messages.at(-1)?.id.startsWith("stream:") && (
              <>
                <span className="dale-task-dot" aria-hidden="true" />
                <span>
                  {c.activity || "DALE is searching the collection…"}
                </span>
              </>
            )}
            <button type="button" onClick={c.cancel}>
              Stop
            </button>
          </div>
        )}
        {!c.isThinking && c.state?.turn?.status === "awaiting_ui" && (
          <section
            className="dale-action-card"
            aria-label="Interrupted browser action"
          >
            <p>
              {c.state.actions.find((a) => a.outcome)?.outcome ||
                "A browser action is awaiting acknowledgment."}
            </p>
            {c.state.actions.some((a) => a.operation.type === "tabs") && (
              <button type="button" onClick={c.recoverTabs}>
                Open requested tabs
              </button>
            )}
            {c.state.actions
              .filter((a) => a.interaction === "file")
              .map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => c.recoverFile(a.id)}
                  aria-label="Choose file for DALE task"
                >
                  Choose file
                </button>
              ))}
            <button type="button" onClick={() => void c.resume()}>
              Resume browser action
            </button>{" "}
            <button type="button" onClick={c.cancel}>
              Cancel pending action
            </button>
          </section>
        )}
        {!c.isThinking &&
          ["running", "failed"].includes(c.state?.turn?.status || "") && (
            <section className="dale-action-card">
              <p>
                {c.state?.turn?.status === "failed"
                  ? "This request did not finish. Your request is saved."
                  : "The server still records an active turn."}
              </p>
              <button type="button" onClick={() => void c.refresh()}>
                Refresh turn status
              </button>{" "}
              <button type="button" onClick={() => void c.resume()}>
                Resume saved task
              </button>{" "}
              <button type="button" onClick={c.cancel}>
                Cancel active turn
              </button>
            </section>
          )}
        {c.voiceDraft && (
          <p>Review the transcript in the input before sending.</p>
        )}
        {displayedError && (
          <div className="dale-task-status dale-task-error">
            <p role="alert">{displayedError}</p>
            {c.messages.findLast(message => message.sender === "user") && <button type="button" onClick={() => {
              setInput(c.messages.findLast(message => message.sender === "user")!.text);
              requestAnimationFrame(() => document.querySelector<HTMLInputElement>('[aria-label="Message DALE"]')?.focus());
            }}>Edit last request</button>}
            <p>Your submitted request and saved history remain available. Retry or resume when the provider is available.</p>
          </div>
        )}
      </div>
      <form
        className="dale-sidecar-input-bar"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <div className="dale-input-box">
          <button
            type="button"
            aria-label={c.isListening ? "Stop voice input" : "Voice input"}
            className="dale-mic-btn"
            onClick={c.isListening ? c.stopListening : c.startListening}
          >
            {c.isListening ? <MicOff size={16} /> : <Mic size={16} />}
          </button>
          <input
            aria-label="Message DALE"
            value={input || c.voiceDraft}
            onChange={(e) => {
              setInput(e.target.value);
              c.clearVoiceDraft();
            }}
            placeholder="Ask DALE or describe a task…"
            maxLength={6000}
          />
          <button
            aria-label="Send message"
            type="submit"
            disabled={c.isThinking || !(input || c.voiceDraft).trim()}
          >
            <Send size={16} />
          </button>
        </div>
      </form>
    </aside>
  );
}
