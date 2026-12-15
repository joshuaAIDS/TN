// The small report pieces (markup as legacy, text as snapshot).
import { cleanup } from "@testing-library/react";
import { Icon, ScoreBlock, Tag, Card, Kv, NotChecked } from "../../bodies.jsx";
import { L, same } from "../legacyKit.js";

afterEach(cleanup);

describe("small pieces", () => {
  it("Icon: known icon (path), circle icon, unknown icon", () => {
    for (const n of ["plot", "coin", "road", "doc", "ruler", "arrow", "check", "alert", "down", "close", "open"])
      same(L.icon(n), <Icon n={n} />);
    same(L.icon("plot", "big"), <Icon n="plot" cls="big" />);
    same(L.icon("nope"), <Icon n="nope" />);
    same(L.icon("check"), <Icon n="check" />);
  });
  it("ScoreBlock", () => {
    same(L.scoreBlock(72, "HIGH"), <ScoreBlock n={72} level="HIGH" />);
    same(L.scoreBlock(130, "MEDIUM"), <ScoreBlock n={130} level="MEDIUM" />);
    same(L.scoreBlock(0, "LOW"), <ScoreBlock n={0} level="LOW" />);
  });
  it("Tag escapes text", () => {
    same(L.tag("Fetched", "ok"), <Tag cls="ok">Fetched</Tag>);
    same(L.tag("TNGIS"), <Tag>TNGIS</Tag>);
    same(L.tag("a<b>&c"), <Tag>{"a<b>&c"}</Tag>);
  });
  it("Card: last word italic, optional sub and badge", () => {
    same(
      L.card("plot", "Plot and location", "Boundary", "<p>body</p>", L.tag("TNGIS")),
      <Card ic="plot" title="Plot and location" sub="Boundary" badge={<Tag>TNGIS</Tag>}>
        <p>body</p>
      </Card>,
    );
    same(
      L.card("coin", "Value", "", "<p>x</p>"),
      <Card ic="coin" title="Value" sub="">
        <p>x</p>
      </Card>,
    );
  });
  it("Kv drops rows with undefined or empty values", () => {
    same(
      L.kv([["A", "1"], ["B", undefined], ["C", ""], ["D", "<b>x</b>"]]),
      <Kv rows={[["A", "1"], ["B", undefined], ["C", ""], ["D", <b key="x">x</b>]]} />,
    );
  });
  it("NotChecked", () => {
    const c = same(L.notChecked("the thing"), <NotChecked what="the thing" />);
    expect(c.textContent).toBe("Not checked: the thing.");
  });
});
