import assert from "node:assert/strict"
import test from "node:test"
import { app } from "./index"

test("documents the email creation timestamp as a required number", async () => {
  const response = await app.request("/openapi.json")
  assert.equal(response.status, 200)

  const document = (await response.json()) as ReturnType<
    typeof app.getOpenAPIDocument
  >
  const request = document.paths?.["/emails"]?.post?.requestBody
  assert.ok(request && "content" in request)

  const schema = request.content["application/json"]?.schema
  assert.ok(schema && "properties" in schema)
  assert.ok(schema.required?.includes("creation_timestamp"))
  assert.deepEqual(schema.properties?.creation_timestamp, {
    type: "number",
    example: 123456789,
  })
})
