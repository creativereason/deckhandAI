import { describe, expect, it } from "vitest";
import { cityOf, homePlace, isNear, placeInPosting, searchWords, statedLocation } from "@/lib/near-place";

describe("isNear", () => {
  it.each([["", "Austin, TX"], ["Austin", ""], ["", ""]])("is false when %j or %j is empty", (location, place) => {
    expect(isNear(location, place)).toBe(false);
  });
  it.each([
    ["Austin", "Austin, TX"], ["Austin, Texas", "Austin, TX"], ["Austin, Texas, United States", "austin tx"], ["Greater Austin Area", "Austin"],
    ["Austin, Texas Metropolitan Area", "Austin, TX"], ["St Louis", "St. Louis, MO"], ["Greater St. Louis", "Saint Louis, Missouri"],
    ["Dallas-Fort Worth Metroplex", "Dallas, TX"], ["New York City Metropolitan Area", "New York, NY"], ["San Francisco Bay Area", "San Francisco, CA"],
    ["Washington DC-Baltimore Area", "Washington, DC"], ["Winston-Salem, North Carolina", "Winston-Salem, NC"], ["Bay Area", "Bay Area"],
  ])("puts %s near %s", (location, place) => {
    expect(isNear(location, place)).toBe(true);
  });
  it.each([
    ["Denver", "Austin, TX"], ["Portland, Maine", "Portland, OR"], ["New York, New York", "York, PA"], ["United States", "Austin, TX"],
    ["Port St. Lucie, Florida", "St. Louis, MO"], ["East St. Louis, Illinois", "St. Louis, MO"], ["Texas", "Austin, TX"],
  ])("does not put %s near %s", (location, place) => {
    expect(isNear(location, place)).toBe(false);
  });
});

describe("statedLocation", () => {
  it("is empty when no location is given", () => {
    expect(statedLocation("Recruiter at Harborline. Studied at the University of Missouri-Saint Louis")).toBe("");
  });
  it.each([
    ["Experience: Harborline · Location: St Louis · 500+ connections on LinkedIn.", "St Louis"],
    ["Location: Greater St. Louis 500+ connections on LinkedIn.", "Greater St. Louis"],
    ["Location: Austin, Texas, United States · 9 connections", "Austin, Texas"],
    ["Austin, Texas, United States · Recruiter · Harborline", "Austin, Texas"],
    ["Location: Austin…", "Austin"],
  ])("reads %j", (text, location) => {
    expect(statedLocation(text)).toBe(location);
  });
  it.each(["Location: Mercy Hospital · 5 connections", "Location: Remote with travel · 5 connections", "Location: United States · 5 connections", "Location: 4th floor · x"])("ignores %j", (text) => {
    expect(statedLocation(text)).toBe("");
  });
});

describe("placeInPosting", () => {
  it.each(["", "Great team. We have customers in Austin, TX.", "Location: Remote, US", "Location: Remote (company is in Austin, TX)"])("finds nothing in %j", (notes) => {
    expect(placeInPosting(notes)).toBe("");
  });
  it.each([
    ["Location: St. Louis, MO", "St. Louis, MO"], ["Hybrid in Austin, TX, three days a week", "Austin, TX"], ["Location: Hybrid Austin, TX", "Austin, TX"],
    ["Based in New York, NY.", "New York, NY"], ["Locations: Denver, CO or Austin, TX", "Denver, CO"], ["On-site, Winston-Salem, NC", "Winston-Salem, NC"],
  ])("reads %j", (notes, place) => {
    expect(placeInPosting(notes)).toBe(place);
  });
});

describe("homePlace", () => {
  it("is empty with no saved location, else the metro area, else the hub city", () => {
    expect(homePlace(undefined)).toBe("");
    expect(homePlace({ hub_city: " Round Rock ", hub_state: "TX" })).toBe("Round Rock, TX");
    expect(homePlace({ hub_city: "Round Rock", hub_state: "TX", hub_metro: " Austin, TX " })).toBe("Austin, TX");
  });
});

describe("place words", () => {
  it("spells out the state for a web search, and names just the city for LinkedIn", () => {
    expect(searchWords("St. Louis, MO")).toBe("St. Louis Missouri");
    expect(searchWords("Toronto, Ontario")).toBe("Toronto Ontario");
    expect(cityOf("St. Louis, MO")).toBe("St. Louis");
    expect(cityOf("Austin TX")).toBe("Austin");
  });
});
