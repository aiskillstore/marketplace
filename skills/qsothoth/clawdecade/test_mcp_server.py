#!/usr/bin/env python3
"""Unit and optional live smoke tests for mcp_server.py."""

from __future__ import annotations

import json
import re
import subprocess
import sys
import unittest
from pathlib import Path
from unittest import mock
from urllib.parse import parse_qs, urlsplit

import mcp_server

SERVER_PATH = Path(__file__).resolve().parent / "mcp_server.py"


class McpServerUnitTests(unittest.TestCase):
	def test_tools_list_exposes_four_read_only_tools(self) -> None:
		names = [t["name"] for t in mcp_server.TOOLS]
		self.assertEqual(
			names,
			["audit_ai_crawler_readiness", "compare_ai_visibility_costs", "search_clawdecade_docs", "compare_ai_crawler_access"],
		)

	def test_audit_requires_target(self) -> None:
		res = mcp_server.call_tool("audit_ai_crawler_readiness", {"target": "   "})
		self.assertTrue(res["isError"])

	def test_second_input_checked_before_network(self) -> None:
		with mock.patch.object(mcp_server,"http_get") as get:
			for target in ("example.com", "EXAMPLE.com./page", "secret.local", "127.0.0.1",
			               "https://person:secret@public.org/", "https://public.org/?secret=test",
			               "https://public.org/#secret", "public.org:123", "internal", "file:///hidden"):
				r = mcp_server.call_tool("compare_ai_crawler_access",dict(target="example.com",peer=target))
				self.assertTrue(r["isError"])
				self.assertNotIn("secret",str(r))
			get.assert_not_called()

	def reports(self):
		return [dict(hostname=host,auditedAt="2026-12-24T16:56:00Z",httpStatus=200,
		             robotsPolicyVerified=True, crawlerMatrix=[
		                 dict(token=bot, allowed=host=="example.org" or bot!="OAI-SearchBot")
		                 for bot in (*mcp_server.SEARCH_BOTS,"GPTBot")])
		        for host in ("example.com","example.org")]

	def run_pair(self, pair, a="example.com"):
		with mock.patch.object(mcp_server,"http_get",side_effect=list(map(json.dumps,pair))) as get:
			r = mcp_server.call_tool("compare_ai_crawler_access",dict(target=a,peer="example.org"))
		self.assertEqual(get.call_count,2)
		self.assertNotIn("isError",r)
		return r["content"][0]["text"]

	def test_search_training_and_retest(self):
		reports = self.reports()
		reports[0]["crawlerMatrix"][-1]["allowed"] = False
		t = self.run_pair(reports)
		self.assertIn("Blocked on A and allowed on B: OAI-SearchBot.",t)
		self.assertIn("| GPTBot | Block | Allow |",t)
		link = urlsplit(t.split()[-1])
		self.assertEqual(link.fragment, "a=example.com&b=example.org")
		self.assertNotIn("example.", link.query)

	def test_unverified_fallback_never_becomes_allow(self):
		reports = self.reports()
		reports[1].update(robotsPolicyVerified=False, httpStatus=503, contentSignals={"search":"no"})
		t = self.run_pair(reports,"example.com/privatepath")
		self.assertIn("| OAI-SearchBot | Block | Unknown |",t)
		self.assertIn("search=no",t)
		self.assertIn("page HTTP 503",t)
		self.assertNotIn("privatepath",t)
		self.assertNotIn("Blocked on A",t)

	def test_redirect_and_incomplete_matrix(self):
		pair = self.reports()
		pair[1]["hostname"] = pair[0]["hostname"]
		pair[1]["crawlerMatrix"].pop(1)
		t = self.run_pair(pair)
		self.assertIn("same host",t)
		self.assertIn("Unknown search rules: Claude-SearchBot",t)
		self.assertNotIn("Blocked on A",t)

	def test_single_audit_does_not_share_paths(self):
		with mock.patch.object(mcp_server,"http_get",return_value="# Audit") as get:
			r = mcp_server.call_tool("audit_ai_crawler_readiness",dict(target="example.org/help",fresh=True))
			get.assert_called_once_with("/api/audit?target=https%3A%2F%2Fexample.org%2Fhelp&format=md&fresh=1")
			self.assertNotIn("/help",r["content"][0]["text"])
			self.assertIn("ref=skill",r["content"][0]["text"])

	def test_search_requires_query(self) -> None:
		res = mcp_server.call_tool("search_clawdecade_docs", {"query": ""})
		self.assertTrue(res["isError"])

	def test_compare_keeps_exact_prompts_in_quote_and_link(self) -> None:
		row = dict(vendorName="Example", plan={"name":"Team"}, totalMonthlyUsd=71,
		           sourceUrl="https://example.org/pricing", verifiedDate="2026-12-16")
		for prompts in (75, 76, 1, 500):
			with self.subTest(prompts=prompts):
				query = dict(seats=3, prompts=prompts, billing="annual")
				data = dict(query=query, vendors=[row, dict(row, vendorName="Missing", totalMonthlyUsd=None, plan=None)])
				with mock.patch.object(mcp_server, "http_get", return_value=json.dumps(data)) as get:
					res = mcp_server.call_tool("compare_ai_visibility_costs", query)
				params = f"seats=3&prompts={prompts}&billing=annual"
				get.assert_called_once_with("/api/tco?" + params)
				self.assertNotIn("isError", res)
				text = res["content"][0]["text"]
				for part in (f"{prompts} daily prompts", "Team", "$71/month", "monthly equivalent",
				             "Price unavailable", "2026-12-16", "https://example.org/pricing"):
					self.assertIn(part, text)
				self.assertEqual(text.split()[-1], "https://clawdecade.com/compare/ai-visibility-tools/"
				                 f"?{params}&ref=skill&utm_campaign=mcp-budget#tco-form")

	def test_unverified_pack_prices_are_estimates(self) -> None:
		query = dict(seats=1, prompts=162, billing="monthly")
		row = dict(vendorName="Example", totalMonthlyUsd=254, sourceUrl="https://example.org",
		           usdCheckoutVerified=False, verifiedDate="2026-12-26")
		with mock.patch.object(mcp_server, "http_get", return_value=json.dumps(dict(query=query, vendors=[row]))):
			text = mcp_server.pricing_report(query)
		self.assertIn("$254/month (estimate", text)
		self.assertNotIn("verified 2026", text)

	def test_rejects_wrong_counts_and_types_in_returned_query(self) -> None:
		row = dict(vendorName="Example", totalMonthlyUsd=71, sourceUrl="https://example.org", verifiedDate="2026-12-16")
		for field, requested, returned in (("prompts", 75, 100), ("prompts", 25, 25.0), ("prompts", 1, True),
		                                   ("prompts", 25, "25"), ("seats", 1, True), ("seats", 1, 1.0)):
			with self.subTest(field=field, returned=returned):
				query = dict(seats=1, prompts=25, billing="monthly")
				query[field] = requested
				data = dict(query={**query, field: returned}, vendors=[row])
				with mock.patch.object(mcp_server, "http_get", return_value=json.dumps(data)):
					res = mcp_server.call_tool("compare_ai_visibility_costs", query)
				self.assertTrue(res.get("isError"))
				self.assertNotIn("$71", res["content"][0]["text"])

	def test_refuses_static_empty_mismatched_or_invalid_quotes(self) -> None:
		q = dict(seats=1, prompts=25, billing="monthly")
		for response in ["# General pricing", json.dumps(dict(query=q, vendors=[])),
		                 json.dumps(dict(query=dict(q,seats=5), vendors=[{}])),
		                 json.dumps(dict(query=q, vendors=[dict(totalMonthlyUsd=-1)]))]:
			with mock.patch.object(mcp_server, "http_get", return_value=response):
				self.assertTrue(mcp_server.call_tool("compare_ai_visibility_costs", {})["isError"])

	def test_engine_filter_roundtrip_and_nonmatching_response(self):
		query = dict(seats=6, prompts=75, billing="monthly", engines=["chatgpt", "google_aio", "claude"])
		row = dict(vendorName="Example", totalMonthlyUsd=None, pricingUrl="https://example.com", verifiedDate="2026-12-16")
		def run(reply):
			with mock.patch.object(mcp_server, "http_get", return_value=json.dumps(dict(query=reply, vendors=[row]))) as get:
				res = mcp_server.call_tool("compare_ai_visibility_costs", dict(query, engines=list(reversed(query["engines"]))))
			get.assert_called_once()
			return res, urlsplit(get.call_args.args[0])
		res, api = run(query)
		self.assertNotIn("isError", res)
		text = res["content"][0]["text"]
		self.assertIn("Price unavailable", text)
		self.assertIn("Required engines: chatgpt, google_aio, claude", text)
		link = urlsplit(text.split()[-1])
		self.assertEqual(link.path, "/tools/ai-visibility-tco-calculator/")
		self.assertEqual(link.fragment, "tco-calc-workbench-heading")
		self.assertEqual(parse_qs(api.query)["prompts"], ["75"])
		self.assertEqual(parse_qs(api.query)["engines"], query["engines"])
		self.assertEqual(parse_qs(link.query), dict(parse_qs(api.query), ref=["skill"], utm_campaign=["mcp-budget"]))
		self.assertTrue(run(dict(query, engines=["chatgpt"]))[0]["isError"])
		self.assertTrue(run({k:v for k,v in query.items() if k != "engines"})[0]["isError"])

	def test_invalid_engine_filters_never_send_a_cheaper_query(self):
		with mock.patch.object(mcp_server, "http_get") as get:
			for value in ([], None, "claude", ["claude", "claude"], ["chatgpt", "other"], [False], [{}]):
				self.assertTrue(mcp_server.call_tool("compare_ai_visibility_costs", {"engines": value})["isError"])
			self.assertTrue(mcp_server.call_tool("compare_ai_visibility_costs", {"engine": "claude"})["isError"])
			get.assert_not_called()

	def test_does_not_silently_downsize(self) -> None:
		with mock.patch.object(mcp_server, "http_get") as mocked:
			for args in [{"seats":101}, {"prompts":501}, {"billing":"weekly"}, {"prompts":0}, {"seats":True},
			             {"prompts":True}, {"prompts":75.0}, {"prompts":"75"}, {"prompts":None}, {"prompts":1.5}]:
				self.assertTrue(mcp_server.call_tool("compare_ai_visibility_costs", args)["isError"])
			mocked.assert_not_called()

	def test_docs_use_dynamic_endpoint(self) -> None:
		for name in ("README.md", "SKILL.md"):
			doc = (SERVER_PATH.parent / name).read_text()
			self.assertIn("/api/tco?seats=", doc)
			self.assertNotIn("/compare/ai-visibility-tools/index.md?seats=", doc)

	def test_search_builds_well_known_path(self) -> None:
		with mock.patch.object(mcp_server, "http_get", return_value="# Results") as mocked:
			res = mcp_server.call_tool("search_clawdecade_docs", {"query": "peec ai pricing"})
		mocked.assert_called_once_with("/.well-known/search?q=peec%20ai%20pricing")
		self.assertNotIn("isError", res)
		self.assertIn("https://clawdecade.com/agent/?ref=mcp", res["content"][0]["text"])

	def test_server_json_manifest_valid(self) -> None:
		manifest_path = Path(__file__).resolve().parent / "server.json"
		manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
		project = (manifest_path.parent / "pyproject.toml").read_text()
		version = re.search(r'^version = "([^"]+)"$', project, re.M).group(1)
		self.assertEqual(manifest["version"], version)
		self.assertEqual(manifest["packages"][0]["version"], version)
		self.assertEqual(mcp_server.SERVER_INFO["version"], version)
		self.assertIn("/" + version + " ", mcp_server.USER_AGENT)
		self.assertIn(f'"clawdecade-mcp@{version}"', (manifest_path.parent / "README.md").read_text())
		self.assertEqual(manifest["websiteUrl"], "https://clawdecade.com/agent/")
		self.assertEqual(manifest["packages"][0]["transport"]["type"], "stdio")

	def test_one_stream_handles_new_and_legacy_clients_and_ignores_notifications(self):
		meta = {"io.modelcontextprotocol/protocolVersion": "2026-07-28"}
		def request(n, method, **kwargs):
			return json.dumps(dict(jsonrpc="2.0", id=n, method=method, params=kwargs))
		inputs = [
			request(0, "initialize", protocolVersion="2024-11-05"),
			'{"jsonrpc":"2.0","method":"notifications/initialized"}',
			request(1, "ping"),
			'{"jsonrpc":"2.0","method":"notifications/cancelled","params":{"requestId":1}}',
			'bad json',
			request(2, "server/discover", _meta=meta),
			request("list", "tools/list", _meta=meta),
			request(3, "tools/call", name="compare_ai_visibility_costs", arguments={"seats": 0}, _meta=meta),
			request(4, "tools/list", _meta={"io.modelcontextprotocol/protocolVersion": "3000-01-01"}),
			request(5, "tools/call", name="unknown", arguments={}),
			request(6, "tools/call", name="compare_ai_visibility_costs", arguments=[]),
			request(7, "tools/list"),
		]
		proc = subprocess.run([sys.executable, str(SERVER_PATH)], input="\n".join(inputs) + "\n",
		                      text=True, capture_output=True, timeout=10, check=True)
		replies = [json.loads(line) for line in proc.stdout.splitlines()]
		self.assertEqual([r["id"] for r in replies], [0, 1, None, 2, "list", 3, 4, 5, 6, 7])
		self.assertEqual(replies[0]["result"]["protocolVersion"], "2024-11-05")
		self.assertEqual(replies[1]["result"], {})
		self.assertEqual(replies[2]["error"]["code"], -32700)
		self.assertIn("2026-07-28", replies[3]["result"]["supportedVersions"])
		for r in replies[3:6]:
			self.assertEqual(r["result"]["resultType"], "complete")
			self.assertEqual(r["result"]["_meta"]["io.modelcontextprotocol/serverInfo"], mcp_server.SERVER_INFO)
		self.assertEqual(replies[4]["result"]["cacheScope"], "public")
		self.assertTrue(replies[5]["result"]["isError"])
		self.assertEqual([r["error"]["code"] for r in replies[6:9]], [-32022, -32602, -32602])
		self.assertEqual(replies[9]["result"]["tools"], replies[4]["result"]["tools"])
		self.assertTrue(all(t["annotations"]["readOnlyHint"] for t in replies[9]["result"]["tools"]))


def run_live_smoke() -> None:
	requests = [
		{
			"jsonrpc": "2.0",
			"id": 1,
			"method": "initialize",
			"params": {"protocolVersion": "2024-11-05", "capabilities": {}, "clientInfo": {"name": "smoke", "version": "1.0"}},
		},
		{"jsonrpc": "2.0", "method": "notifications/initialized"},
		{"jsonrpc": "2.0", "id": 2, "method": "tools/list"},
		{"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {"name": "search_clawdecade_docs", "arguments": {"query": "peec ai pricing"}}},
		{"jsonrpc": "2.0", "id": 4, "method": "tools/call", "params": {"name": "compare_ai_visibility_costs", "arguments": {"seats": 1, "prompts": 25, "billing": "monthly"}}},
	]
	payload = "\n".join(json.dumps(r) for r in requests) + "\n"
	proc = subprocess.run(
		[sys.executable, str(SERVER_PATH)],
		input=payload,
		text=True,
		capture_output=True,
		timeout=30,
		check=True,
	)
	lines = [json.loads(line) for line in proc.stdout.splitlines() if line.strip()]
	assert len(lines) == 4, f"expected 4 JSON-RPC responses, got {len(lines)}"
	for resp in lines:
		assert "error" not in resp, f"unexpected error: {resp}"
	assert "search results" in lines[2]["result"]["content"][0]["text"].lower()
	assert "peec ai" in lines[3]["result"]["content"][0]["text"].lower()
	print("Live stdio MCP smoke test passed (4/4 responses).")


if __name__ == "__main__":
	if "--live" in sys.argv:
		sys.argv.remove("--live")
		unittest.main(exit=False)
		run_live_smoke()
	else:
		unittest.main()
