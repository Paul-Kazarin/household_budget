var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// node_modules/hono/dist/http-exception.js
var HTTPException = class extends Error {
  static {
    __name(this, "HTTPException");
  }
  res;
  status;
  /**
  * Creates an instance of `HTTPException`.
  * @param status - HTTP status code for the exception. Defaults to 500.
  * @param options - Additional options for the exception.
  */
  constructor(status = 500, options) {
    super(options?.message, { cause: options?.cause });
    this.res = options?.res;
    this.status = status;
  }
  /**
  * Returns the response object associated with the exception.
  * If a response object is not provided, a new response is created with the error message and status code.
  * @returns The response object.
  */
  getResponse() {
    if (this.res) return new Response(this.res.body, {
      status: this.status,
      headers: this.res.headers
    });
    return new Response(this.message, { status: this.status });
  }
};

// node_modules/hono/dist/request/constants.js
var GET_MATCH_RESULT = /* @__PURE__ */ Symbol();

// node_modules/hono/dist/utils/buffer.js
var bufferToFormData = /* @__PURE__ */ __name((arrayBuffer, contentType) => {
  return new Response(arrayBuffer, { headers: { "Content-Type": contentType.replace(/^[^;]+/, (mediaType) => mediaType.toLowerCase()) } }).formData();
}, "bufferToFormData");

// node_modules/hono/dist/utils/body.js
var MAX_NESTED_OBJECTS = 1e4;
var isRawRequest = /* @__PURE__ */ __name((request) => "headers" in request, "isRawRequest");
var parseBody = /* @__PURE__ */ __name(async (request, options = /* @__PURE__ */ Object.create(null)) => {
  const { all = false, dot = false } = options;
  const mediaType = (isRawRequest(request) ? request.headers : request.raw.headers).get("Content-Type")?.split(";")[0].trim().toLowerCase();
  if (mediaType === "multipart/form-data" || mediaType === "application/x-www-form-urlencoded") return parseFormData(request, {
    all,
    dot
  });
  return {};
}, "parseBody");
async function parseFormData(request, options) {
  if (!isRawRequest(request) && request.bodyCache.formData) return convertFormDataToBodyData(await request.bodyCache.formData, options);
  const headers = isRawRequest(request) ? request.headers : request.raw.headers;
  const arrayBuffer = await request.arrayBuffer();
  const formDataPromise = bufferToFormData(arrayBuffer, headers.get("Content-Type") || "");
  if (!isRawRequest(request)) request.bodyCache.formData = formDataPromise;
  const formData = await formDataPromise;
  if (formData) return convertFormDataToBodyData(formData, options);
  return {};
}
__name(parseFormData, "parseFormData");
function convertFormDataToBodyData(formData, options) {
  const form = /* @__PURE__ */ Object.create(null);
  const nestingState = { count: 0 };
  formData.forEach((value, key) => {
    if (!(options.all || key.endsWith("[]"))) form[key] = value;
    else handleParsingAllValues(form, key, value);
  });
  if (options.dot) Object.entries(form).forEach(([key, value]) => {
    if (key.includes(".")) {
      handleParsingNestedValues(form, key, value, nestingState);
      delete form[key];
    }
  });
  return form;
}
__name(convertFormDataToBodyData, "convertFormDataToBodyData");
var handleParsingAllValues = /* @__PURE__ */ __name((form, key, value) => {
  if (form[key] !== void 0) {
    if (Array.isArray(form[key])) form[key].push(value);
    else form[key] = [form[key], value];
  } else if (!key.endsWith("[]")) form[key] = value;
  else form[key] = [value];
}, "handleParsingAllValues");
var handleParsingNestedValues = /* @__PURE__ */ __name((form, key, value, state) => {
  if (/(?:^|\.)__proto__\./.test(key)) return;
  let nestedForm = form;
  const keys = key.split(".", 34);
  if (keys.length > 33) throwNestingLimitExceeded();
  keys.forEach((key2, index) => {
    if (index === keys.length - 1) nestedForm[key2] = value;
    else {
      if (!nestedForm[key2] || typeof nestedForm[key2] !== "object" || Array.isArray(nestedForm[key2]) || nestedForm[key2] instanceof File) {
        if (state.count++ >= MAX_NESTED_OBJECTS) throwNestingLimitExceeded();
        nestedForm[key2] = /* @__PURE__ */ Object.create(null);
      }
      nestedForm = nestedForm[key2];
    }
  });
}, "handleParsingNestedValues");
var throwNestingLimitExceeded = /* @__PURE__ */ __name(() => {
  throw new Error("Nesting limit exceeded");
}, "throwNestingLimitExceeded");

// node_modules/hono/dist/utils/url.js
var splitPath = /* @__PURE__ */ __name((path) => {
  const paths = path.split("/");
  if (paths[0] === "") paths.shift();
  return paths;
}, "splitPath");
var splitRoutingPath = /* @__PURE__ */ __name((routePath2) => {
  const { groups, path } = extractGroupsFromPath(routePath2);
  const paths = splitPath(path);
  return replaceGroupMarks(paths, groups);
}, "splitRoutingPath");
var extractGroupsFromPath = /* @__PURE__ */ __name((path) => {
  const groups = [];
  path = path.replace(/\{[^}]+\}/g, (match2, index) => {
    const mark = `@${index}`;
    groups.push([mark, match2]);
    return mark;
  });
  return {
    groups,
    path
  };
}, "extractGroupsFromPath");
var replaceGroupMarks = /* @__PURE__ */ __name((paths, groups) => {
  for (let i = groups.length - 1; i >= 0; i--) {
    const [mark] = groups[i];
    for (let j = paths.length - 1; j >= 0; j--) if (paths[j].includes(mark)) {
      paths[j] = paths[j].replace(mark, groups[i][1]);
      break;
    }
  }
  return paths;
}, "replaceGroupMarks");
var patternCache = {};
var getPattern = /* @__PURE__ */ __name((label, next) => {
  if (label === "*") return "*";
  const match2 = label.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
  if (match2) {
    const cacheKey = `${label}#${next}`;
    if (!patternCache[cacheKey]) {
      if (match2[2]) patternCache[cacheKey] = next && next[0] !== ":" && next[0] !== "*" ? [
        cacheKey,
        match2[1],
        new RegExp(`^${match2[2]}(?=/${next})`)
      ] : [
        label,
        match2[1],
        new RegExp(`^${match2[2]}$`)
      ];
      else patternCache[cacheKey] = [
        label,
        match2[1],
        true
      ];
    }
    return patternCache[cacheKey];
  }
  return null;
}, "getPattern");
var tryDecode = /* @__PURE__ */ __name((str, decoder2) => {
  try {
    return decoder2(str);
  } catch {
    return str.replace(/(?:%[0-9A-Fa-f]{2})+/g, (match2) => {
      try {
        return decoder2(match2);
      } catch {
        return match2;
      }
    });
  }
}, "tryDecode");
var decodeURIWithPreservedPercent = /* @__PURE__ */ __name((value) => decodeURI(value.includes("%25") ? value.replace(/%25/g, "%2525") : value), "decodeURIWithPreservedPercent");
var getPath = /* @__PURE__ */ __name((request) => {
  const url = request.url;
  const start = url.indexOf("/", url.indexOf(":") + 4);
  let i = start;
  for (; i < url.length; i++) {
    const charCode = url.charCodeAt(i);
    if (charCode === 37) {
      const queryIndex = url.indexOf("?", i);
      const hashIndex = url.indexOf("#", i);
      const end = queryIndex === -1 ? hashIndex === -1 ? void 0 : hashIndex : hashIndex === -1 ? queryIndex : Math.min(queryIndex, hashIndex);
      const path = url.slice(start, end);
      const decoded = tryDecode(path, decodeURIWithPreservedPercent);
      if (/%(?![0-9A-Fa-f]{2})/.test(path)) {
        const rewritten = new URL("http://localhost");
        rewritten.pathname = decoded.replace(/[\\\t\n\r]/g, encodeURIComponent);
        if (tryDecode(rewritten.pathname, decodeURIWithPreservedPercent) !== decoded) return tryDecode(path.replace(/%(?![0-9A-Fa-f]{2})/g, "%25"), decodeURIWithPreservedPercent);
      }
      return decoded;
    } else if (charCode === 63 || charCode === 35) break;
  }
  return url.slice(start, i);
}, "getPath");
var getPathNoStrict = /* @__PURE__ */ __name((request) => {
  const result = getPath(request);
  return result.length > 1 && result.at(-1) === "/" ? result.slice(0, -1) : result;
}, "getPathNoStrict");
var mergePath = /* @__PURE__ */ __name((base, sub, ...rest) => {
  if (rest.length) sub = mergePath(sub, ...rest);
  return `${base?.[0] === "/" ? "" : "/"}${base}${sub === "/" ? "" : `${base?.at(-1) === "/" ? "" : "/"}${sub?.[0] === "/" ? sub.slice(1) : sub}`}`;
}, "mergePath");
var checkOptionalParameter = /* @__PURE__ */ __name((path) => {
  if (path.charCodeAt(path.length - 1) !== 63 || !path.includes(":")) return null;
  const segments = path.split("/");
  const results = [];
  let basePath = "";
  segments.forEach((segment) => {
    if (segment !== "" && !/\:/.test(segment)) basePath += "/" + segment;
    else if (/\:/.test(segment)) {
      if (segment.charCodeAt(segment.length - 1) === 63) {
        if (results.length === 0 && basePath === "") results.push("/");
        else results.push(basePath);
        const optionalSegment = segment.slice(0, -1);
        basePath += "/" + optionalSegment;
        results.push(basePath);
      } else basePath += "/" + segment;
    }
  });
  return results.filter((v, i, a) => a.indexOf(v) === i);
}, "checkOptionalParameter");
var tryDecodeURIComponent = /* @__PURE__ */ __name((str) => str.indexOf("%") !== -1 ? tryDecode(str, decodeURIComponent_) : str, "tryDecodeURIComponent");
var _decodeURI = /* @__PURE__ */ __name((value) => {
  if (value.indexOf("+") !== -1) value = value.replace(/\+/g, " ");
  return tryDecodeURIComponent(value);
}, "_decodeURI");
var _getQueryParam = /* @__PURE__ */ __name((url, key, multiple) => {
  const hashIndex = url.indexOf("#", 8);
  if (hashIndex !== -1) url = url.slice(0, hashIndex);
  let encoded;
  if (!multiple && key && !/[%+&=]/.test(key)) {
    const queryIndex = url.indexOf("?", 8);
    let keyIndex2 = queryIndex;
    if (keyIndex2 === -1) return;
    if (!url.startsWith(key, keyIndex2 + 1)) keyIndex2 = url.indexOf(`&${key}`, keyIndex2 + 1);
    while (keyIndex2 !== -1) {
      const trailingKeyCode = url.charCodeAt(keyIndex2 + key.length + 1);
      if (trailingKeyCode === 61 || trailingKeyCode === 38 || isNaN(trailingKeyCode)) {
        if (keyIndex2 > queryIndex && /(?:^|&)[^=&]*[%+]/.test(url.slice(queryIndex + 1, keyIndex2))) break;
        if (trailingKeyCode === 61) {
          const valueIndex = keyIndex2 + key.length + 2;
          const endIndex = url.indexOf("&", valueIndex);
          return _decodeURI(url.slice(valueIndex, endIndex === -1 ? void 0 : endIndex));
        }
        return "";
      }
      keyIndex2 = url.indexOf(`&${key}`, keyIndex2 + 1);
    }
    encoded = /[%+]/.test(url);
    if (!encoded) return;
  }
  const results = /* @__PURE__ */ Object.create(null);
  encoded ??= /[%+]/.test(url);
  let keyIndex = url.indexOf("?", 8);
  while (keyIndex !== -1) {
    const nextKeyIndex = url.indexOf("&", keyIndex + 1);
    let valueIndex = url.indexOf("=", keyIndex);
    if (valueIndex > nextKeyIndex && nextKeyIndex !== -1) valueIndex = -1;
    let name = url.slice(keyIndex + 1, valueIndex === -1 ? nextKeyIndex === -1 ? void 0 : nextKeyIndex : valueIndex);
    if (encoded) name = _decodeURI(name);
    keyIndex = nextKeyIndex;
    if (name === "") continue;
    let value;
    if (valueIndex === -1) value = "";
    else {
      value = url.slice(valueIndex + 1, nextKeyIndex === -1 ? void 0 : nextKeyIndex);
      if (encoded) value = _decodeURI(value);
    }
    if (multiple) {
      if (!(results[name] && Array.isArray(results[name]))) results[name] = [];
      results[name].push(value);
    } else results[name] ??= value;
  }
  return key ? results[key] : results;
}, "_getQueryParam");
var getQueryParam = _getQueryParam;
var getQueryParams = /* @__PURE__ */ __name((url, key) => {
  return _getQueryParam(url, key, true);
}, "getQueryParams");
var decodeURIComponent_ = decodeURIComponent;

// node_modules/hono/dist/request.js
var HonoRequest = class {
  static {
    __name(this, "HonoRequest");
  }
  /**
  * `.raw` can get the raw Request object.
  *
  * @see {@link https://hono.dev/docs/api/request#raw}
  *
  * @example
  * ```ts
  * // For Cloudflare Workers
  * app.post('/', async (c) => {
  *   const metadata = c.req.raw.cf?.hostMetadata?
  *   ...
  * })
  * ```
  */
  raw;
  #validatedData;
  #matchResult;
  routeIndex = 0;
  /**
  * `.path` can get the pathname of the request.
  *
  * @see {@link https://hono.dev/docs/api/request#path}
  *
  * @example
  * ```ts
  * app.get('/about/me', (c) => {
  *   const pathname = c.req.path // `/about/me`
  * })
  * ```
  */
  path;
  bodyCache = {};
  constructor(request, path = "/", matchResult = [[]]) {
    this.raw = request;
    this.path = path;
    this.#matchResult = matchResult;
  }
  param(key) {
    return key ? this.#getDecodedParam(key) : this.#getAllDecodedParams();
  }
  #getDecodedParam(key) {
    const paramKey = this.#matchResult[0][this.routeIndex]?.[1][key];
    const param = this.#getParamValue(paramKey);
    return param && tryDecodeURIComponent(param);
  }
  #getAllDecodedParams() {
    const decoded = {};
    const keys = Object.keys(this.#matchResult[0][this.routeIndex]?.[1] ?? {});
    for (const key of keys) {
      const value = this.#getParamValue(this.#matchResult[0][this.routeIndex][1][key]);
      if (value !== void 0) decoded[key] = tryDecodeURIComponent(value);
    }
    return decoded;
  }
  #getParamValue(paramKey) {
    return this.#matchResult[1] ? this.#matchResult[1][paramKey] : paramKey;
  }
  query(key) {
    return getQueryParam(this.url, key);
  }
  queries(key) {
    return getQueryParams(this.url, key);
  }
  header(name) {
    if (name) return this.raw.headers.get(name) ?? void 0;
    const headerData = /* @__PURE__ */ Object.create(null);
    this.raw.headers.forEach((value, key) => {
      headerData[key] = value;
    });
    return headerData;
  }
  async parseBody(options) {
    return parseBody(this, options);
  }
  #cachedBody = /* @__PURE__ */ __name((key) => {
    const { bodyCache, raw: raw2 } = this;
    const cachedBody = bodyCache[key];
    if (cachedBody) return cachedBody;
    for (const anyCachedKey in bodyCache) return bodyCache[anyCachedKey].then((body) => {
      if (anyCachedKey === "json") body = JSON.stringify(body);
      const contentType = anyCachedKey === "formData" ? void 0 : raw2.headers.get("content-type");
      return new Response(body, { headers: contentType ? { "Content-Type": contentType } : void 0 })[key]();
    });
    return bodyCache[key] = raw2[key]();
  }, "#cachedBody");
  /**
  * `.json()` can parse Request body of type `application/json`
  *
  * @see {@link https://hono.dev/docs/api/request#json}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.json()
  * })
  * ```
  */
  json() {
    return this.#cachedBody("text").then((text2) => JSON.parse(text2));
  }
  /**
  * `.text()` can parse Request body of type `text/plain`
  *
  * @see {@link https://hono.dev/docs/api/request#text}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.text()
  * })
  * ```
  */
  text() {
    return this.#cachedBody("text");
  }
  /**
  * `.arrayBuffer()` parse Request body as an `ArrayBuffer`
  *
  * @see {@link https://hono.dev/docs/api/request#arraybuffer}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.arrayBuffer()
  * })
  * ```
  */
  arrayBuffer() {
    return this.#cachedBody("arrayBuffer");
  }
  /**
  * `.bytes()` parses the request body as a `Uint8Array`.
  *
  * @see {@link https://hono.dev/docs/api/request#bytes}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.bytes()
  * })
  * ```
  */
  bytes() {
    return this.#cachedBody("arrayBuffer").then((buffer) => new Uint8Array(buffer));
  }
  /**
  * Parses the request body as a `Blob`.
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.blob();
  * });
  * ```
  * @see https://hono.dev/docs/api/request#blob
  */
  blob() {
    return this.#cachedBody("blob");
  }
  /**
  * Parses the request body as `FormData`.
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.formData();
  * });
  * ```
  * @see https://hono.dev/docs/api/request#formdata
  */
  formData() {
    return this.#cachedBody("formData");
  }
  /**
  * Adds validated data to the request.
  *
  * @param target - The target of the validation.
  * @param data - The validated data to add.
  */
  addValidatedData(target, data) {
    (this.#validatedData ??= {})[target] = data;
  }
  valid(target) {
    return this.#validatedData?.[target];
  }
  /**
  * `.url` can get the request url strings.
  *
  * @see {@link https://hono.dev/docs/api/request#url}
  *
  * @example
  * ```ts
  * app.get('/about/me', (c) => {
  *   const url = c.req.url // `http://localhost:8787/about/me`
  *   ...
  * })
  * ```
  */
  get url() {
    return this.raw.url;
  }
  /**
  * `.method` can get the method name of the request.
  *
  * @see {@link https://hono.dev/docs/api/request#method}
  *
  * @example
  * ```ts
  * app.get('/about/me', (c) => {
  *   const method = c.req.method // `GET`
  * })
  * ```
  */
  get method() {
    return this.raw.method;
  }
  get [GET_MATCH_RESULT]() {
    return this.#matchResult;
  }
  /**
  * `.matchedRoutes` can return a matched route in the handler
  *
  * @deprecated
  *
  * Use matchedRoutes helper defined in "hono/route" instead.
  *
  * @see {@link https://hono.dev/docs/api/request#matchedroutes}
  *
  * @example
  * ```ts
  * app.use('*', async function logger(c, next) {
  *   await next()
  *   c.req.matchedRoutes.forEach(({ handler, method, path }, i) => {
  *     const name = handler.name || (handler.length < 2 ? '[handler]' : '[middleware]')
  *     console.log(
  *       method,
  *       ' ',
  *       path,
  *       ' '.repeat(Math.max(10 - path.length, 0)),
  *       name,
  *       i === c.req.routeIndex ? '<- respond from here' : ''
  *     )
  *   })
  * })
  * ```
  */
  get matchedRoutes() {
    return this.#matchResult[0].map(([[, route]]) => route);
  }
  /**
  * `.routePath` can retrieve the path registered within the handler
  *
  * @deprecated
  *
  * Use routePath helper defined in "hono/route" instead.
  *
  * @see {@link https://hono.dev/docs/api/request#routepath}
  *
  * @example
  * ```ts
  * app.get('/posts/:id', (c) => {
  *   return c.json({ path: c.req.routePath })
  * })
  * ```
  */
  get routePath() {
    return this.#matchResult[0].map(([[, route]]) => route)[this.routeIndex].path;
  }
};

// node_modules/hono/dist/utils/html.js
var HtmlEscapedCallbackPhase = {
  Stringify: 1,
  BeforeStream: 2,
  Stream: 3
};
var raw = /* @__PURE__ */ __name((value, callbacks) => {
  const escapedString = new String(value);
  escapedString.isEscaped = true;
  escapedString.callbacks = callbacks;
  return escapedString;
}, "raw");
var resolveCallback = /* @__PURE__ */ __name(async (str, phase, preserveCallbacks, context, buffer) => {
  if (typeof str === "object" && !(str instanceof String)) {
    if (!(str instanceof Promise)) str = str.toString();
    if (str instanceof Promise) str = await str;
  }
  const callbacks = str.callbacks;
  if (!callbacks?.length) return Promise.resolve(str);
  if (buffer) buffer[0] += str;
  else buffer = [str];
  const resStr = Promise.all(callbacks.map((c) => c({
    phase,
    buffer,
    context
  }))).then((res) => Promise.all(res.filter(Boolean).map((str2) => resolveCallback(str2, phase, false, context, buffer))).then(() => buffer[0]));
  if (preserveCallbacks) return raw(await resStr, callbacks);
  else return resStr;
}, "resolveCallback");

// node_modules/hono/dist/context.js
var TEXT_PLAIN = "text/plain; charset=UTF-8";
var setDefaultContentType = /* @__PURE__ */ __name((contentType, headers) => {
  return {
    "Content-Type": contentType,
    ...headers
  };
}, "setDefaultContentType");
var createResponseInstance = /* @__PURE__ */ __name((body, init) => new Response(body, init), "createResponseInstance");
var Context = class {
  static {
    __name(this, "Context");
  }
  #rawRequest;
  #req;
  /**
  * `.env` can get bindings (environment variables, secrets, KV namespaces, D1 database, R2 bucket etc.) in Cloudflare Workers.
  *
  * @see {@link https://hono.dev/docs/api/context#env}
  *
  * @example
  * ```ts
  * // Environment object for Cloudflare Workers
  * app.get('*', async c => {
  *   const counter = c.env.COUNTER
  * })
  * ```
  */
  env = {};
  #var;
  finalized = false;
  /**
  * `.error` can get the error object from the middleware if the Handler throws an error.
  *
  * @see {@link https://hono.dev/docs/api/context#error}
  *
  * @example
  * ```ts
  * app.use('*', async (c, next) => {
  *   await next()
  *   if (c.error) {
  *     // do something...
  *   }
  * })
  * ```
  */
  error;
  #status;
  #executionCtx;
  #res;
  #layout;
  #renderer;
  #notFoundHandler;
  #preparedHeaders;
  #matchResult;
  #path;
  /**
  * Creates an instance of the Context class.
  *
  * @param req - The Request object.
  * @param options - Optional configuration options for the context.
  */
  constructor(req, options) {
    this.#rawRequest = req;
    if (options) {
      this.#executionCtx = options.executionCtx;
      this.env = options.env;
      this.#notFoundHandler = options.notFoundHandler;
      this.#path = options.path;
      this.#matchResult = options.matchResult;
    }
  }
  /**
  * `.req` is the instance of {@link HonoRequest}.
  */
  get req() {
    this.#req ??= new HonoRequest(this.#rawRequest, this.#path, this.#matchResult);
    return this.#req;
  }
  /**
  * @see {@link https://hono.dev/docs/api/context#event}
  * The FetchEvent associated with the current request.
  *
  * @throws Will throw an error if the context does not have a FetchEvent.
  */
  get event() {
    if (this.#executionCtx && "respondWith" in this.#executionCtx) return this.#executionCtx;
    else throw Error("This context has no FetchEvent");
  }
  /**
  * @see {@link https://hono.dev/docs/api/context#executionctx}
  * The ExecutionContext associated with the current request.
  *
  * @throws Will throw an error if the context does not have an ExecutionContext.
  */
  get executionCtx() {
    if (this.#executionCtx) return this.#executionCtx;
    else throw Error("This context has no ExecutionContext");
  }
  /**
  * @see {@link https://hono.dev/docs/api/context#res}
  * The Response object for the current request.
  */
  get res() {
    return this.#res ||= createResponseInstance(null, { headers: this.#preparedHeaders ??= new Headers() });
  }
  /**
  * Sets the Response object for the current request.
  *
  * @param _res - The Response object to set.
  */
  set res(_res) {
    if (this.#res && _res) {
      _res = createResponseInstance(_res.body, _res);
      for (const [k, v] of this.#res.headers.entries()) {
        if (k === "content-type") continue;
        if (k === "set-cookie") {
          const cookies = this.#res.headers.getSetCookie();
          _res.headers.delete("set-cookie");
          for (const cookie of cookies) _res.headers.append("set-cookie", cookie);
        } else _res.headers.set(k, v);
      }
    }
    this.#res = _res;
    this.finalized = true;
  }
  /**
  * `.render()` can create a response within a layout.
  *
  * @see {@link https://hono.dev/docs/api/context#render-setrenderer}
  *
  * @example
  * ```ts
  * app.get('/', (c) => {
  *   return c.render('Hello!')
  * })
  * ```
  */
  render = /* @__PURE__ */ __name((...args) => {
    this.#renderer ??= (content) => this.html(content);
    return this.#renderer(...args);
  }, "render");
  /**
  * Sets the layout for the response.
  *
  * @param layout - The layout to set.
  * @returns The layout function.
  */
  setLayout = /* @__PURE__ */ __name((layout) => this.#layout = layout, "setLayout");
  /**
  * Gets the current layout for the response.
  *
  * @returns The current layout function.
  */
  getLayout = /* @__PURE__ */ __name(() => this.#layout, "getLayout");
  /**
  * `.setRenderer()` can set the layout in the custom middleware.
  *
  * @see {@link https://hono.dev/docs/api/context#render-setrenderer}
  *
  * @example
  * ```tsx
  * app.use('*', async (c, next) => {
  *   c.setRenderer((content) => {
  *     return c.html(
  *       <html>
  *         <body>
  *           <p>{content}</p>
  *         </body>
  *       </html>
  *     )
  *   })
  *   await next()
  * })
  * ```
  */
  setRenderer = /* @__PURE__ */ __name((renderer) => {
    this.#renderer = renderer;
  }, "setRenderer");
  /**
  * `.header()` can set headers.
  *
  * @see {@link https://hono.dev/docs/api/context#header}
  *
  * @example
  * ```ts
  * app.get('/welcome', (c) => {
  *   // Set headers
  *   c.header('X-Message', 'Hello!')
  *   c.header('Content-Type', 'text/plain')
  *
  *   // Append multiple headers using the append option (e.g. Vary)
  *   c.header('Vary', 'Accept-Encoding', { append: true })
  *   c.header('Vary', 'User-Agent', { append: true })
  *
  *   return c.body('Thank you for coming')
  * })
  * ```
  */
  header = /* @__PURE__ */ __name((name, value, options) => {
    if (this.finalized && !this.#res.bodyUsed) this.#res = createResponseInstance(this.#res.body, this.#res);
    const headers = this.#res ? this.#res.headers : this.#preparedHeaders ??= new Headers();
    if (value === void 0) headers.delete(name);
    else if (options?.append) headers.append(name, value);
    else headers.set(name, value);
  }, "header");
  status = /* @__PURE__ */ __name((status) => {
    this.#status = status;
  }, "status");
  /**
  * `.set()` can set the value specified by the key.
  *
  * @see {@link https://hono.dev/docs/api/context#set-get}
  *
  * @example
  * ```ts
  * app.use('*', async (c, next) => {
  *   c.set('message', 'Hono is hot!!')
  *   await next()
  * })
  * ```
  */
  set = /* @__PURE__ */ __name((key, value) => {
    this.#var ??= /* @__PURE__ */ new Map();
    this.#var.set(key, value);
  }, "set");
  /**
  * `.get()` can use the value specified by the key.
  *
  * @see {@link https://hono.dev/docs/api/context#set-get}
  *
  * @example
  * ```ts
  * app.get('/', (c) => {
  *   const message = c.get('message')
  *   return c.text(`The message is "${message}"`)
  * })
  * ```
  */
  get = /* @__PURE__ */ __name((key) => {
    return this.#var ? this.#var.get(key) : void 0;
  }, "get");
  /**
  * `.var` can access the value of a variable.
  *
  * @see {@link https://hono.dev/docs/api/context#var}
  *
  * @example
  * ```ts
  * const result = c.var.client.oneMethod()
  * ```
  */
  get var() {
    if (!this.#var) return {};
    return Object.fromEntries(this.#var);
  }
  #newResponse(data, arg, headers) {
    let responseHeaders = this.#res ? new Headers(this.#res.headers) : this.#preparedHeaders;
    if (typeof arg === "object" && arg.headers) {
      responseHeaders ??= new Headers();
      for (const [key, value] of new Headers(arg.headers)) if (key === "set-cookie") responseHeaders.append(key, value);
      else responseHeaders.set(key, value);
    }
    if (headers) {
      if (!responseHeaders) {
        let count = 0;
        for (const k in headers) if (++count > 1 || typeof headers[k] !== "string") {
          responseHeaders = new Headers();
          break;
        }
      }
      if (responseHeaders) for (const k in headers) {
        const v = headers[k];
        if (typeof v === "string") responseHeaders.set(k, v);
        else {
          responseHeaders.delete(k);
          for (const v2 of v) responseHeaders.append(k, v2);
        }
      }
    }
    const status = typeof arg === "number" ? arg : arg?.status ?? this.#status;
    return createResponseInstance(data, {
      status,
      headers: responseHeaders ?? headers
    });
  }
  newResponse = /* @__PURE__ */ __name((...args) => this.#newResponse(...args), "newResponse");
  /**
  * `.body()` can return the HTTP response.
  * You can set headers with `.header()` and set HTTP status code with `.status`.
  * This can also be set in `.text()`, `.json()` and so on.
  *
  * @see {@link https://hono.dev/docs/api/context#body}
  *
  * @example
  * ```ts
  * app.get('/welcome', (c) => {
  *   // Set headers
  *   c.header('X-Message', 'Hello!')
  *   c.header('Content-Type', 'text/plain')
  *   // Set HTTP status code
  *   c.status(201)
  *
  *   // Return the response body
  *   return c.body('Thank you for coming')
  * })
  * ```
  */
  body = /* @__PURE__ */ __name((data, arg, headers) => this.#newResponse(data, arg, headers), "body");
  /**
  * `.text()` can render text as `Content-Type:text/plain`.
  *
  * @see {@link https://hono.dev/docs/api/context#text}
  *
  * @example
  * ```ts
  * app.get('/say', (c) => {
  *   return c.text('Hello!')
  * })
  * ```
  */
  text = /* @__PURE__ */ __name((text2, arg, headers) => {
    return !this.#preparedHeaders && !this.#status && !arg && !headers && !this.finalized ? new Response(text2) : this.#newResponse(text2, arg, setDefaultContentType(TEXT_PLAIN, headers));
  }, "text");
  /**
  * `.json()` can render JSON as `Content-Type:application/json`.
  *
  * @see {@link https://hono.dev/docs/api/context#json}
  *
  * @example
  * ```ts
  * app.get('/api', (c) => {
  *   return c.json({ message: 'Hello!' })
  * })
  * ```
  */
  json = /* @__PURE__ */ __name((object, arg, headers) => {
    return this.#newResponse(JSON.stringify(object), arg, setDefaultContentType("application/json", headers));
  }, "json");
  html = /* @__PURE__ */ __name((html, arg, headers) => {
    const res = /* @__PURE__ */ __name((html2) => this.#newResponse(html2, arg, setDefaultContentType("text/html; charset=UTF-8", headers)), "res");
    return typeof html === "object" ? resolveCallback(html, HtmlEscapedCallbackPhase.Stringify, false, {}).then(res) : res(html);
  }, "html");
  /**
  * `.redirect()` can Redirect, default status code is 302.
  *
  * @see {@link https://hono.dev/docs/api/context#redirect}
  *
  * @example
  * ```ts
  * app.get('/redirect', (c) => {
  *   return c.redirect('/')
  * })
  * app.get('/redirect-permanently', (c) => {
  *   return c.redirect('/', 301)
  * })
  * ```
  */
  redirect = /* @__PURE__ */ __name((location, status) => {
    const locationString = String(location);
    this.header("Location", !/[^\x00-\xFF]/.test(locationString) ? locationString : encodeURI(locationString));
    return this.newResponse(null, status ?? 302);
  }, "redirect");
  /**
  * `.notFound()` can return the Not Found Response.
  *
  * @see {@link https://hono.dev/docs/api/context#notfound}
  *
  * @example
  * ```ts
  * app.get('/notfound', (c) => {
  *   return c.notFound()
  * })
  * ```
  */
  notFound = /* @__PURE__ */ __name(() => {
    this.#notFoundHandler ??= () => createResponseInstance();
    return this.#notFoundHandler(this);
  }, "notFound");
};

// node_modules/hono/dist/compose.js
var compose = /* @__PURE__ */ __name((middleware, onError, onNotFound) => {
  return (context, next) => {
    let index = -1;
    return dispatch(0);
    async function dispatch(i) {
      if (i <= index) throw new Error("next() called multiple times");
      index = i;
      let res;
      let isError = false;
      let handler;
      if (middleware[i]) {
        handler = middleware[i][0][0];
        context.req.routeIndex = i;
      } else handler = i === middleware.length && next || void 0;
      if (handler) try {
        res = await handler(context, () => dispatch(i + 1));
      } catch (err) {
        if (err instanceof Error && onError) {
          context.error = err;
          res = await onError(err, context);
          isError = true;
        } else throw err;
      }
      else if (context.finalized === false && onNotFound) res = await onNotFound(context);
      if (res && (context.finalized === false || isError)) context.res = res;
      return context;
    }
    __name(dispatch, "dispatch");
  };
}, "compose");

// node_modules/hono/dist/helper/route/index.js
var matchedRoutes = /* @__PURE__ */ __name((c) => c.req[GET_MATCH_RESULT][0].map(([[, route]]) => route), "matchedRoutes");
var routePath = /* @__PURE__ */ __name((c, index) => matchedRoutes(c).at(index ?? c.req.routeIndex)?.path ?? "", "routePath");

// node_modules/hono/dist/router.js
var METHODS = [
  "get",
  "post",
  "put",
  "delete",
  "options",
  "patch",
  "query"
];
var MESSAGE_MATCHER_IS_ALREADY_BUILT = "Can not add a route since the matcher is already built.";
var UnsupportedPathError = class extends Error {
  static {
    __name(this, "UnsupportedPathError");
  }
};

// node_modules/hono/dist/utils/constants.js
var COMPOSED_HANDLER = "__COMPOSED_HANDLER";

// node_modules/hono/dist/utils/mount.js
var countTrailingSlashes = /* @__PURE__ */ __name((path) => {
  let index = path.length;
  while (index > 0 && path.charCodeAt(index - 1) === 47) index--;
  return path.length - index;
}, "countTrailingSlashes");
var getPathPrefixLength = /* @__PURE__ */ __name((c, pathPrefix, routePath2) => {
  if (!/[:*]/.test(pathPrefix)) return pathPrefix.length;
  const path = c.req.path;
  const matchResult = c.req[GET_MATCH_RESULT];
  const paramNames = /* @__PURE__ */ new Set();
  let length = 0;
  for (const part of splitRoutingPath(pathPrefix)) {
    if (part[0] === ":" && part.endsWith("}?")) throw new Error(`mount(): Optional regular expression parameters are not supported in "${routePath2}".`);
    const pattern = getPattern(part);
    if (pattern && pattern !== "*") {
      const name = pattern[1];
      if (paramNames.has(name)) throw new Error(`mount(): Duplicate path parameter "${name}" in "${routePath2}".`);
      paramNames.add(name);
    }
    if (pattern && pattern !== "*" && pattern[2] !== true) {
      const value = matchResult.length === 2 ? matchResult[1][matchResult[0][c.req.routeIndex][1][pattern[1]]] : matchResult[0][c.req.routeIndex][1][pattern[1]];
      length += value.length + 1;
    } else if (pattern || part.endsWith("*")) {
      const end = path.indexOf("/", length + 1);
      length = end === -1 ? path.length : end;
    } else length += part.length + 1;
  }
  return length;
}, "getPathPrefixLength");
var createMountedRequest = /* @__PURE__ */ __name((c, pathPrefix, routePath2) => {
  if (/[^/]\*$/.test(routePath2)) throw new Error(`mount(): Wildcard must follow "/" in "${routePath2}".`);
  const prefixLength = getPathPrefixLength(c, pathPrefix, routePath2);
  const path = c.req.path.slice(prefixLength) || "/";
  if (prefixLength > c.req.path.length || path[0] !== "/" || /\/(?:\.|%2e){1,2}(?:\/|$)/i.test(path)) throw new HTTPException(400, { message: "Invalid mounted path" });
  const rawUrl = c.req.raw.url;
  if (/^[^/?#]*\/\/[^/?#\\]*[?#\\]/.test(rawUrl)) throw new HTTPException(400, { message: "Invalid mounted path" });
  const rawPathEnd = rawUrl.search(/[?#]/);
  const rawTrailingSlashes = countTrailingSlashes(rawPathEnd === -1 ? rawUrl : rawUrl.slice(0, rawPathEnd));
  if (rawTrailingSlashes > 1 && countTrailingSlashes(c.req.path) === rawTrailingSlashes - 1) throw new HTTPException(400, { message: "Invalid mounted path" });
  const url = new URL(rawUrl);
  url.pathname = path.replace(/[\\\t\n\r]/g, encodeURIComponent);
  if (path.includes("%")) {
  }
  return new Request(url, c.req.raw);
}, "createMountedRequest");

// node_modules/hono/dist/hono-base.js
var notFoundHandler = /* @__PURE__ */ __name((c) => {
  return c.text("404 Not Found", 404);
}, "notFoundHandler");
var errorHandler = /* @__PURE__ */ __name((err, c) => {
  if ("getResponse" in err) {
    const res = err.getResponse();
    return c.newResponse(res.body, res);
  }
  console.error(err);
  return c.text("Internal Server Error", 500);
}, "errorHandler");
var Hono = class Hono2 {
  static {
    __name(this, "Hono");
  }
  get;
  post;
  put;
  delete;
  options;
  patch;
  query;
  all;
  on;
  use;
  router;
  getPath;
  _basePath = "/";
  #path = "/";
  routes = [];
  constructor(options = {}) {
    [...METHODS, "all"].forEach((method) => {
      this[method] = (args1, ...args) => {
        const methodName = method.toUpperCase();
        if (typeof args1 === "string") this.#path = args1;
        else this.#addRoute(methodName, this.#path, args1);
        args.forEach((handler) => {
          this.#addRoute(methodName, this.#path, handler);
        });
        return this;
      };
    });
    this.on = (method, path, ...handlers) => {
      for (const p of [path].flat()) {
        this.#path = p;
        for (const m of [method].flat()) {
          const methodName = m.toUpperCase();
          for (const handler of handlers) this.#addRoute(methodName, this.#path, handler);
        }
      }
      return this;
    };
    this.use = (arg1, ...handlers) => {
      if (typeof arg1 === "string") this.#path = arg1;
      else {
        this.#path = "*";
        handlers.unshift(arg1);
      }
      handlers.forEach((handler) => {
        this.#addRoute("ALL", this.#path, handler);
      });
      return this;
    };
    const { strict, ...optionsWithoutStrict } = options;
    Object.assign(this, optionsWithoutStrict);
    this.getPath = strict ?? true ? options.getPath ?? getPath : getPathNoStrict;
  }
  #clone() {
    const clone = new Hono2({
      router: this.router,
      getPath: this.getPath
    });
    clone.errorHandler = this.errorHandler;
    clone.#notFoundHandler = this.#notFoundHandler;
    clone.routes = this.routes;
    return clone;
  }
  #notFoundHandler = notFoundHandler;
  errorHandler = errorHandler;
  /**
  * `.route()` allows grouping other Hono instance in routes.
  *
  * @see {@link https://hono.dev/docs/api/routing#grouping}
  *
  * @param {string} path - base Path
  * @param {Hono} app - other Hono instance
  * @returns {Hono} routed Hono instance
  *
  * @example
  * ```ts
  * const app = new Hono()
  * const app2 = new Hono()
  *
  * app2.get("/user", (c) => c.text("user"))
  * app.route("/api", app2) // GET /api/user
  * ```
  */
  route(path, app2) {
    const subApp = this.basePath(path);
    app2.routes.map((r) => {
      let handler;
      if (app2.errorHandler === errorHandler) handler = r.handler;
      else {
        handler = /* @__PURE__ */ __name(async (c, next) => (await compose([], app2.errorHandler)(c, () => r.handler(c, next))).res, "handler");
        handler[COMPOSED_HANDLER] = r.handler;
      }
      subApp.#addRoute(r.method, r.path, handler, r.basePath);
    });
    return this;
  }
  /**
  * `.basePath()` allows base paths to be specified.
  *
  * @see {@link https://hono.dev/docs/api/routing#base-path}
  *
  * @param {string} path - base Path
  * @returns {Hono} changed Hono instance
  *
  * @example
  * ```ts
  * const api = new Hono().basePath('/api')
  * ```
  */
  basePath(path) {
    const subApp = this.#clone();
    subApp._basePath = mergePath(this._basePath, path);
    return subApp;
  }
  /**
  * `.onError()` handles an error and returns a customized Response.
  *
  * @see {@link https://hono.dev/docs/api/hono#error-handling}
  *
  * @param {ErrorHandler} handler - request Handler for error
  * @returns {Hono} changed Hono instance
  *
  * @example
  * ```ts
  * app.onError((err, c) => {
  *   console.error(`${err}`)
  *   return c.text('Custom Error Message', 500)
  * })
  * ```
  */
  onError = /* @__PURE__ */ __name((handler) => {
    this.errorHandler = handler;
    return this;
  }, "onError");
  /**
  * `.notFound()` allows you to customize a Not Found Response.
  *
  * @see {@link https://hono.dev/docs/api/hono#not-found}
  *
  * @param {NotFoundHandler} handler - request handler for not-found
  * @returns {Hono} changed Hono instance
  *
  * @example
  * ```ts
  * app.notFound((c) => {
  *   return c.text('Custom 404 Message', 404)
  * })
  * ```
  */
  notFound = /* @__PURE__ */ __name((handler) => {
    this.#notFoundHandler = handler;
    return this;
  }, "notFound");
  /**
  * `.mount()` allows you to mount applications built with other frameworks into your Hono application.
  *
  * @deprecated Use `mount()` from `hono/mount` instead. `.mount()` will be removed in v5.
  *
  * @see {@link https://hono.dev/docs/api/hono#mount}
  *
  * @param {string} path - base Path
  * @param {Function} applicationHandler - other Request Handler
  * @param {MountOptions} [options] - options of `.mount()`
  * @returns {Hono} mounted Hono instance
  * @throws {Error} If automatic request rewriting encounters duplicate path parameter names or an optional regular expression parameter.
  * @throws {HTTPException} With status 400 if automatic request rewriting cannot safely preserve the routed path.
  *
  * @example
  * ```ts
  * import { Router as IttyRouter } from 'itty-router'
  * import { Hono } from 'hono'
  * // Create itty-router application
  * const ittyRouter = IttyRouter()
  * // GET /itty-router/hello
  * ittyRouter.get('/hello', () => new Response('Hello from itty-router'))
  *
  * const app = new Hono()
  * app.mount('/itty-router', ittyRouter.handle)
  * ```
  *
  * @example
  * ```ts
  * const app = new Hono()
  * // Send the request to another application without modification.
  * app.mount('/app', anotherApp, {
  *   replaceRequest: (req) => req,
  * })
  * ```
  */
  mount(path, applicationHandler, options) {
    let replaceRequest;
    let optionHandler;
    if (options) {
      if (typeof options === "function") optionHandler = options;
      else {
        optionHandler = options.optionHandler;
        if (options.replaceRequest === false) replaceRequest = /* @__PURE__ */ __name((request) => request, "replaceRequest");
        else replaceRequest = options.replaceRequest;
      }
    }
    const getOptions = optionHandler ? (c) => {
      const options2 = optionHandler(c);
      return Array.isArray(options2) ? options2 : [options2];
    } : (c) => {
      let executionContext = void 0;
      try {
        executionContext = c.executionCtx;
      } catch {
      }
      return [c.env, executionContext];
    };
    const defaultReplaceRequest = /* @__PURE__ */ __name((c) => {
      const mountedRoutePath = routePath(c);
      return createMountedRequest(c, mountedRoutePath.replace(/\/?\*$/, ""), mountedRoutePath);
    }, "defaultReplaceRequest");
    const handler = /* @__PURE__ */ __name(async (c, next) => {
      const res = await applicationHandler(replaceRequest ? replaceRequest(c.req.raw) : defaultReplaceRequest(c), ...getOptions(c));
      if (res) return res;
      await next();
    }, "handler");
    this.#addRoute("ALL", mergePath(path, "*"), handler);
    return this;
  }
  #addRoute(method, path, handler, baseRoutePath) {
    path = mergePath(this._basePath, path);
    const r = {
      basePath: baseRoutePath !== void 0 ? mergePath(this._basePath, baseRoutePath) : this._basePath,
      path,
      method,
      handler
    };
    this.router.add(method, path, [handler, r]);
    this.routes.push(r);
  }
  #handleError(err, c) {
    if (err instanceof Error) return this.errorHandler(err, c);
    throw err;
  }
  #dispatch(request, executionCtx, env, method) {
    if (method === "HEAD") return (async () => new Response(null, await this.#dispatch(request, executionCtx, env, "GET")))();
    const path = this.getPath(request, { env });
    const matchResult = this.router.match(method, path);
    const c = new Context(request, {
      path,
      matchResult,
      env,
      executionCtx,
      notFoundHandler: this.#notFoundHandler
    });
    if (matchResult[0].length === 1) {
      let res;
      try {
        res = matchResult[0][0][0][0](c, async () => {
          c.res = await this.#notFoundHandler(c);
        });
      } catch (err) {
        return this.#handleError(err, c);
      }
      return res instanceof Promise ? res.then((resolved) => resolved || (c.finalized ? c.res : this.#notFoundHandler(c))).catch((err) => this.#handleError(err, c)) : res ?? this.#notFoundHandler(c);
    }
    const composed = compose(matchResult[0], this.errorHandler, this.#notFoundHandler);
    return (async () => {
      try {
        const context = await composed(c);
        if (!context.finalized) throw new Error("Context is not finalized. Did you forget to return a Response object or `await next()`?");
        return context.res;
      } catch (err) {
        return this.#handleError(err, c);
      }
    })();
  }
  /**
  * `.fetch()` will be entry point of your app.
  *
  * @see {@link https://hono.dev/docs/api/hono#fetch}
  *
  * @param {Request} request - request Object of request
  * @param {Env} env - env Object
  * @param {ExecutionContext} executionCtx - context of execution
  * @returns {Response | Promise<Response>} response of request
  *
  */
  fetch = /* @__PURE__ */ __name((request, ...rest) => {
    return this.#dispatch(request, rest[1], rest[0], request.method);
  }, "fetch");
  /**
  * `.request()` is a useful method for testing.
  * You can pass a URL or pathname to send a GET request.
  * app will return a Response object.
  * ```ts
  * test('GET /hello is ok', async () => {
  *   const res = await app.request('/hello')
  *   expect(res.status).toBe(200)
  * })
  * ```
  * @see https://hono.dev/docs/api/hono#request
  */
  request = /* @__PURE__ */ __name((input, requestInit, Env, executionCtx) => {
    if (input instanceof Request) return this.fetch(requestInit ? new Request(input, requestInit) : input, Env, executionCtx);
    input = input.toString();
    return this.fetch(new Request(/^https?:\/\//.test(input) ? input : `http://localhost${mergePath("/", input)}`, requestInit), Env, executionCtx);
  }, "request");
  /**
  * `.fire()` automatically adds a global fetch event listener.
  * This can be useful for environments that adhere to the Service Worker API, such as non-ES module Cloudflare Workers.
  * @deprecated
  * Use `fire` from `hono/service-worker` instead.
  * ```ts
  * import { Hono } from 'hono'
  * import { fire } from 'hono/service-worker'
  *
  * const app = new Hono()
  * // ...
  * fire(app)
  * ```
  * @see https://hono.dev/docs/api/hono#fire
  * @see https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API
  * @see https://developers.cloudflare.com/workers/reference/migrate-to-module-workers/
  */
  fire = /* @__PURE__ */ __name(() => {
    addEventListener("fetch", (event) => {
      event.respondWith(this.#dispatch(event.request, event, void 0, event.request.method));
    });
  }, "fire");
};

// node_modules/hono/dist/router/utils.js
var createNullObject = /* @__PURE__ */ __name(() => /* @__PURE__ */ Object.create(null), "createNullObject");

// node_modules/hono/dist/router/reg-exp-router/matcher.js
var emptyParam = [];
function match(method, path) {
  const matchers = this.buildAllMatchers();
  const match2 = /* @__PURE__ */ __name(((method2, path2) => {
    const matcher = matchers[method2] || matchers["ALL"];
    const staticMatch = matcher[2][path2];
    if (staticMatch) return staticMatch;
    const match3 = path2.match(matcher[0]);
    if (!match3) return [[], emptyParam];
    const index = match3.indexOf("", 1);
    return [matcher[1][index], match3];
  }), "match");
  this.match = match2;
  return match2(method, path);
}
__name(match, "match");

// node_modules/hono/dist/router/reg-exp-router/node.js
var LABEL_REG_EXP_STR = "[^/]+";
var ONLY_WILDCARD_REG_EXP_STR = "[^]*";
var TAIL_WILDCARD_REG_EXP_STR = "(?:|/[^]*)";
var PATH_ERROR = /* @__PURE__ */ Symbol();
var regExpMetaChars = /* @__PURE__ */ new Set(".\\+*[^]$()");
function compareKey(a, b) {
  if (a.length === 1) return b.length === 1 ? a < b ? -1 : 1 : -1;
  if (b.length === 1) return 1;
  if (a === "[^]*" || a === "(?:|/[^]*)") return b === "[^]*" ? -1 : 1;
  else if (b === "[^]*" || b === "(?:|/[^]*)") return -1;
  if (a === "[^/]+") return 1;
  else if (b === "[^/]+") return -1;
  return a.length === b.length ? a < b ? -1 : 1 : b.length - a.length;
}
__name(compareKey, "compareKey");
var Node = class Node2 {
  static {
    __name(this, "Node");
  }
  #index;
  #varIndex;
  #children = createNullObject();
  insert(tokens, index, paramMap, context, keys) {
    let node = this;
    for (let i = 0, len = tokens.length; i < len; i++) {
      const token = tokens[i];
      const pattern = token.length === 1 ? token === "*" ? i === len - 1 ? [
        "",
        "",
        ONLY_WILDCARD_REG_EXP_STR
      ] : [
        "",
        "",
        LABEL_REG_EXP_STR
      ] : null : token === "/*" ? [
        "",
        "",
        TAIL_WILDCARD_REG_EXP_STR
      ] : token.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
      let nextNode;
      if (pattern) {
        const name = pattern[1];
        let regexpStr = pattern[2] || "[^/]+";
        if (name && pattern[2]) {
          if (new RegExp(regexpStr).test("")) throw PATH_ERROR;
          regexpStr = regexpStr.replace(/^\((?!\?:)(?=[^)]+\)$)/, "(?:");
          if (/\((?!\?:)/.test(regexpStr)) throw PATH_ERROR;
          if (regexpStr.length === 1 && regExpMetaChars.has(regexpStr)) throw PATH_ERROR;
        }
        keys.push(regexpStr);
        nextNode = node.#children[regexpStr];
        if (!nextNode) {
          if (regexpStr !== "[^]*" && regexpStr !== "(?:|/[^]*)") {
            for (const k in node.#children) if ((regexpStr.length > 1 || k.length > 1) && k !== "[^]*" && k !== "(?:|/[^]*)") throw PATH_ERROR;
          }
          nextNode = node.#children[regexpStr] = new Node2();
        }
        if (name !== "") {
          nextNode.#varIndex ??= context.varIndex++;
          paramMap.push([name, nextNode.#varIndex]);
        }
      } else {
        keys.push(token);
        nextNode = node.#children[token];
        if (!nextNode) {
          for (const k in node.#children) if (k.length > 1 && k !== "[^]*" && k !== "(?:|/[^]*)") throw PATH_ERROR;
          nextNode = node.#children[token] = new Node2();
        }
      }
      node = nextNode;
    }
    if (node.#index !== void 0) throw PATH_ERROR;
    node.#index = index;
  }
  buildRegExpStr() {
    const strList = Object.keys(this.#children).sort(compareKey).map((k) => {
      const c = this.#children[k];
      const childStr = c.buildRegExpStr();
      return childStr === "" ? "" : (typeof c.#varIndex === "number" ? `(${k})@${c.#varIndex}` : regExpMetaChars.has(k) ? `\\${k}` : k) + childStr;
    }).filter(Boolean);
    if (typeof this.#index === "number" && this.#index !== -1) strList.unshift(`#${this.#index}`);
    if (strList.length === 0) return "";
    if (strList.length === 1) return strList[0];
    return "(?:" + strList.join("|") + ")";
  }
};

// node_modules/hono/dist/router/reg-exp-router/trie.js
var Trie = class {
  static {
    __name(this, "Trie");
  }
  #context = { varIndex: 0 };
  #root = new Node();
  #index = 0;
  paths = createNullObject();
  insert(path, isStatic) {
    const keys = [];
    if (isStatic) {
      this.#root.insert(path.split(""), -1, [], this.#context, keys);
      this.paths[path] = [
        -1,
        [],
        keys
      ];
      return;
    }
    const paramAssoc = [];
    const groups = [];
    let markedPath = path;
    for (let i = 0; ; ) {
      let replaced = false;
      markedPath = markedPath.replace(/\{(?:\{[\d,]+\}|[^}])+\}/g, (m) => {
        const mark = `@\\${i}`;
        groups[i] = [mark, m];
        i++;
        replaced = true;
        return mark;
      });
      if (!replaced) break;
    }
    const tokens = markedPath.match(/(?::[^\/]+)|(?:\/\*$)|./gs) || [];
    for (let i = groups.length - 1; i >= 0; i--) {
      const [mark] = groups[i];
      for (let j = tokens.length - 1; j >= 0; j--) if (tokens[j].indexOf(mark) !== -1) {
        tokens[j] = tokens[j].replace(mark, groups[i][1]);
        break;
      }
    }
    this.#root.insert(tokens, this.#index, paramAssoc, this.#context, keys);
    this.paths[path] = [
      this.#index++,
      paramAssoc,
      keys
    ];
  }
  buildRegExp() {
    let regexp = this.#root.buildRegExpStr();
    if (regexp === "") return [
      /^$/,
      [],
      []
    ];
    let captureIndex = 0;
    const indexReplacementMap = [];
    const paramReplacementMap = [];
    regexp = regexp.replace(/#(\d+)|@(\d+)|\.\*\$/g, (_, handlerIndex, paramIndex) => {
      if (handlerIndex !== void 0) {
        indexReplacementMap[++captureIndex] = Number(handlerIndex);
        return "$()";
      }
      if (paramIndex !== void 0) {
        paramReplacementMap[Number(paramIndex)] = ++captureIndex;
        return "";
      }
      return "";
    });
    return [
      new RegExp(`^${regexp}`),
      indexReplacementMap,
      paramReplacementMap
    ];
  }
};

// node_modules/hono/dist/router/reg-exp-router/router.js
function endsWithWildcard(keys) {
  const tail = keys[keys.length - 1];
  return tail === "[^]*" || tail === "(?:|/[^]*)";
}
__name(endsWithWildcard, "endsWithWildcard");
function covers(wildcard, target) {
  const last = wildcard.length - 1;
  for (let i = 0; i < last; i++) if (wildcard[i] !== target[i]) return false;
  return wildcard[last] === "[^]*" || target.length === last || target[last] === "/";
}
__name(covers, "covers");
var RegExpRouter = class {
  static {
    __name(this, "RegExpRouter");
  }
  name = "RegExpRouter";
  #handlers;
  #tries;
  constructor() {
    this.#handlers = { ["ALL"]: [] };
    this.#tries = { ["ALL"]: new Trie() };
  }
  #insertPath(method, path) {
    try {
      this.#tries[method].insert(path, !/\*|\/:/.test(path));
    } catch (e) {
      throw e === PATH_ERROR ? new UnsupportedPathError(path) : e;
    }
  }
  add(method, path, handler) {
    const handlers = this.#handlers;
    if (!handlers) throw new Error(MESSAGE_MATCHER_IS_ALREADY_BUILT);
    const tries = this.#tries;
    if (!handlers[method]) {
      tries[method] = new Trie();
      handlers[method] = [...handlers["ALL"]];
      for (const p in tries["ALL"].paths) this.#insertPath(method, p);
    }
    if (path === "/*") path = "*";
    const methods = method === "ALL" ? Object.keys(handlers) : [method];
    const paths = checkOptionalParameter(path) || [path];
    for (const path2 of paths) for (const m of methods) {
      if (!tries[m].paths[path2]) this.#insertPath(m, path2);
      handlers[m].push([handler, path2]);
    }
  }
  match = match;
  buildAllMatchers() {
    const matchers = createNullObject();
    for (const method of Object.keys(this.#handlers)) matchers[method] = this.#buildMatcher(method);
    this.#handlers = this.#tries = void 0;
    return matchers;
  }
  #buildMatcher(method) {
    const handlers = this.#handlers[method];
    const trie = this.#tries[method];
    const staticMap = createNullObject();
    const handlerData = [];
    const [regexp, indexReplacementMap, paramReplacementMap] = trie.buildRegExp();
    const own = createNullObject();
    const entries = handlers.map(([h, p], i) => {
      (own[p] ??= []).push(i);
      return [h, trie.paths[p][1].reduceRight((map, [key, varIndex]) => {
        map[key] = paramReplacementMap[varIndex];
        return map;
      }, createNullObject())];
    });
    const wildcards = Object.keys(own).filter((p) => endsWithWildcard(trie.paths[p][2]));
    for (const path in trie.paths) {
      const [index, , keys] = trie.paths[path];
      const indexes = [...own[path]];
      for (const p of wildcards) if (p !== path && covers(trie.paths[p][2], keys)) indexes.push(...own[p]);
      const data = indexes.sort((a, b) => a - b).map((i) => entries[i]);
      if (index === -1) {
        const last = Math.max(-1, ...data.flatMap(([, map]) => Object.values(map)));
        staticMap[path] = [data, last === -1 ? emptyParam : path.match(regexp).slice(0, last + 1)];
      } else handlerData[index] = data;
    }
    return [
      regexp,
      indexReplacementMap.map((i) => handlerData[i]),
      staticMap
    ];
  }
};

// node_modules/hono/dist/router/smart-router/router.js
var SmartRouter = class {
  static {
    __name(this, "SmartRouter");
  }
  name = "SmartRouter";
  #routers = [];
  #routes = [];
  constructor(init) {
    this.#routers = init.routers;
  }
  add(method, path, handler) {
    if (!this.#routes) throw new Error(MESSAGE_MATCHER_IS_ALREADY_BUILT);
    this.#routes.push([
      method,
      path,
      handler
    ]);
  }
  match(method, path) {
    if (!this.#routes) throw new Error("Fatal error");
    const routers = this.#routers;
    const routes = this.#routes;
    const len = routers.length;
    let i = 0;
    let res;
    for (; i < len; i++) {
      const router = routers[i];
      try {
        for (let i2 = 0, len2 = routes.length; i2 < len2; i2++) router.add(...routes[i2]);
        res = router.match(method, path);
      } catch (e) {
        if (e instanceof UnsupportedPathError) continue;
        throw e;
      }
      this.match = router.match.bind(router);
      this.#routers = [router];
      this.#routes = void 0;
      break;
    }
    if (i === len) throw new Error("Fatal error");
    this.name = `SmartRouter + ${this.activeRouter.name}`;
    return res;
  }
  get activeRouter() {
    if (this.#routes || this.#routers.length !== 1) throw new Error("No active router has been determined yet.");
    return this.#routers[0];
  }
};

// node_modules/hono/dist/router/trie-router/node.js
var emptyParams = createNullObject();
var order = 0;
var Node3 = class Node4 {
  static {
    __name(this, "Node");
  }
  #methods = [];
  #children = createNullObject();
  #patterns = [];
  #pattern;
  #params = emptyParams;
  insert(method, path, handler) {
    let curNode = this;
    const parts2 = splitRoutingPath(path);
    const possibleKeys = /* @__PURE__ */ new Set();
    let i = 0;
    for (const p of parts2) {
      const nextP = parts2[++i];
      const pattern = getPattern(p, nextP) || (nextP === void 0 && p && p.indexOf("*") === p.length - 1 ? p : null);
      const isParam = Array.isArray(pattern);
      const key = isParam ? pattern[0] : pattern || p;
      const child = curNode.#children[key] ||= new Node4();
      if (pattern && !child.#pattern) {
        child.#pattern = pattern;
        curNode.#patterns.push(child);
      }
      curNode = child;
      if (isParam) possibleKeys.add(pattern[1]);
    }
    curNode.#methods.push({ [method]: {
      handler,
      possibleKeys: [...possibleKeys],
      score: ++order
    } });
  }
  #pushHandlerSets(handlerSets, node, method, nodeParams, params) {
    for (let i = 0, len = node.#methods.length; i < len; i++) {
      const m = node.#methods[i];
      const handlerSet = m[method] || m["ALL"];
      if (handlerSet) {
        handlerSet.params = createNullObject();
        handlerSets.push(handlerSet);
        for (let i2 = 0, len2 = handlerSet.possibleKeys.length; i2 < len2; i2++) {
          const key = handlerSet.possibleKeys[i2];
          handlerSet.params[key] = params?.[key] && !i2 ? params[key] : nodeParams[key] ?? params?.[key];
        }
      }
    }
  }
  search(method, path) {
    const handlerSets = [];
    this.#params = emptyParams;
    let curNodes = [this];
    const parts2 = splitPath(path);
    const curNodesQueue = [];
    const len = parts2.length;
    let partOffsets = null;
    for (let i = 0; i < len; i++) {
      const part = parts2[i];
      const isLast = i === len - 1;
      const tempNodes = [];
      for (let j = 0, len2 = curNodes.length; j < len2; j++) {
        const node = curNodes[j];
        const nextNode = node.#children[part];
        if (nextNode) {
          nextNode.#params = node.#params;
          if (isLast) {
            if (nextNode.#children["*"]) this.#pushHandlerSets(handlerSets, nextNode.#children["*"], method, node.#params);
            this.#pushHandlerSets(handlerSets, nextNode, method, node.#params);
          } else tempNodes.push(nextNode);
        }
        for (const child of node.#patterns) {
          const pattern = child.#pattern;
          const params = node.#params === emptyParams ? {} : { ...node.#params };
          if (typeof pattern === "string") {
            if (pattern === "*" || part.startsWith(pattern.slice(0, -1))) {
              this.#pushHandlerSets(handlerSets, child, method, node.#params);
              if (pattern === "*") {
                child.#params = params;
                tempNodes.push(child);
              }
            }
            continue;
          }
          const [, name, matcher] = pattern;
          if (!part && matcher === true) continue;
          if (matcher !== true) {
            if (!partOffsets) {
              partOffsets = [];
              let offset = path[0] === "/" ? 1 : 0;
              for (let p = 0; p < len; p++) {
                partOffsets[p] = offset;
                offset += parts2[p].length + 1;
              }
            }
            const restPathString = path.slice(partOffsets[i]);
            const m = matcher.exec(restPathString);
            if (m) {
              if (!Object.hasOwn(params, name)) params[name] = m[0];
              this.#pushHandlerSets(handlerSets, child, method, node.#params, params);
              if (m[0].length === restPathString.length && child.#children["*"]) this.#pushHandlerSets(handlerSets, child.#children["*"], method, node.#params, params);
              for (const _ in child.#children) {
                child.#params = params;
                const componentCount = m[0].match(/\//g)?.length ?? 0;
                (curNodesQueue[componentCount] ||= []).push(child);
                break;
              }
              continue;
            }
          }
          if (matcher === true || matcher.test(part)) {
            if (!Object.hasOwn(params, name)) params[name] = part;
            if (isLast) {
              this.#pushHandlerSets(handlerSets, child, method, params, node.#params);
              if (child.#children["*"]) this.#pushHandlerSets(handlerSets, child.#children["*"], method, params, node.#params);
            } else {
              child.#params = params;
              tempNodes.push(child);
            }
          }
        }
      }
      const shifted = curNodesQueue.shift();
      curNodes = shifted ? tempNodes.concat(shifted) : tempNodes;
    }
    if (handlerSets[1]) handlerSets.sort((a, b) => {
      return a.score - b.score;
    });
    return [handlerSets.map(({ handler, params }) => [handler, params])];
  }
};

// node_modules/hono/dist/router/trie-router/router.js
var TrieRouter = class {
  static {
    __name(this, "TrieRouter");
  }
  name = "TrieRouter";
  #node = new Node3();
  add(method, path, handler) {
    for (const result of checkOptionalParameter(path) || [path]) this.#node.insert(method, result, handler);
  }
  match(method, path) {
    return this.#node.search(method, path);
  }
};

// node_modules/hono/dist/hono.js
var Hono3 = class extends Hono {
  static {
    __name(this, "Hono");
  }
  /**
  * Creates an instance of the Hono class.
  *
  * @param options - Optional configuration options for the Hono instance.
  */
  constructor(options = {}) {
    super(options);
    this.router = options.router ?? new SmartRouter({ routers: [new RegExpRouter(), new TrieRouter()] });
  }
};

// node_modules/jose/dist/webapi/lib/buffer_utils.js
var encoder = new TextEncoder();
var decoder = new TextDecoder();
var strictDecoder = new TextDecoder("utf-8", { fatal: true });
var UINT32_RANGE = 2 ** 32;
function concat(...buffers) {
  const size = buffers.reduce((acc, { length }) => acc + length, 0), buf = new Uint8Array(size);
  let i = 0;
  for (const buffer of buffers)
    buf.set(buffer, i), i += buffer.length;
  return buf;
}
__name(concat, "concat");
var NON_ASCII = /[^\x00-\x7f]/;
function encode(string) {
  if (typeof string == "string" && string.length >= 128) {
    if (NON_ASCII.test(string))
      throw new TypeError("non-ASCII string encountered in encode()");
    return encoder.encode(string);
  }
  const bytes = new Uint8Array(string.length);
  for (let i = 0; i < string.length; i++) {
    const code = string.charCodeAt(i);
    if (code > 127)
      throw new TypeError("non-ASCII string encountered in encode()");
    bytes[i] = code;
  }
  return bytes;
}
__name(encode, "encode");
function decodeBase64(encoded, url = false) {
  if (Uint8Array.fromBase64)
    return Uint8Array.fromBase64(encoded, { alphabet: url ? "base64url" : "base64" });
  if (url) {
    if (encoded.includes("+") || encoded.includes("/"))
      throw new TypeError("Invalid base64url");
    encoded = encoded.replace(/-/g, "+").replace(/_/g, "/");
  }
  const binary = atob(encoded), bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++)
    bytes[i] = binary.charCodeAt(i);
  return bytes;
}
__name(decodeBase64, "decodeBase64");

// node_modules/jose/dist/webapi/util/errors.js
var JOSEError = class extends Error {
  static {
    __name(this, "JOSEError");
  }
  static code = "ERR_JOSE_GENERIC";
  code = "ERR_JOSE_GENERIC";
  constructor(message2, options) {
    super(message2, options), this.name = this.constructor.name, Error.captureStackTrace?.(this, this.constructor);
  }
};
var JWTClaimValidationFailed = class extends JOSEError {
  static {
    __name(this, "JWTClaimValidationFailed");
  }
  static code = "ERR_JWT_CLAIM_VALIDATION_FAILED";
  code = "ERR_JWT_CLAIM_VALIDATION_FAILED";
  claim;
  reason;
  payload;
  constructor(message2, payload, claim = "unspecified", reason = "unspecified") {
    super(message2, { cause: { claim, reason, payload } }), this.claim = claim, this.reason = reason, this.payload = payload;
  }
};
var JWTExpired = class extends JOSEError {
  static {
    __name(this, "JWTExpired");
  }
  static code = "ERR_JWT_EXPIRED";
  code = "ERR_JWT_EXPIRED";
  claim;
  reason;
  payload;
  constructor(message2, payload, claim = "unspecified", reason = "unspecified") {
    super(message2, { cause: { claim, reason, payload } }), this.claim = claim, this.reason = reason, this.payload = payload;
  }
};
var JOSEAlgNotAllowed = class extends JOSEError {
  static {
    __name(this, "JOSEAlgNotAllowed");
  }
  static code = "ERR_JOSE_ALG_NOT_ALLOWED";
  code = "ERR_JOSE_ALG_NOT_ALLOWED";
};
var JOSENotSupported = class extends JOSEError {
  static {
    __name(this, "JOSENotSupported");
  }
  static code = "ERR_JOSE_NOT_SUPPORTED";
  code = "ERR_JOSE_NOT_SUPPORTED";
};
var JWSInvalid = class extends JOSEError {
  static {
    __name(this, "JWSInvalid");
  }
  static code = "ERR_JWS_INVALID";
  code = "ERR_JWS_INVALID";
};
var JWTInvalid = class extends JOSEError {
  static {
    __name(this, "JWTInvalid");
  }
  static code = "ERR_JWT_INVALID";
  code = "ERR_JWT_INVALID";
};
var JWKSInvalid = class extends JOSEError {
  static {
    __name(this, "JWKSInvalid");
  }
  static code = "ERR_JWKS_INVALID";
  code = "ERR_JWKS_INVALID";
};
var JWKSNoMatchingKey = class extends JOSEError {
  static {
    __name(this, "JWKSNoMatchingKey");
  }
  static code = "ERR_JWKS_NO_MATCHING_KEY";
  code = "ERR_JWKS_NO_MATCHING_KEY";
  constructor(message2 = "no applicable key found in the JSON Web Key Set", options) {
    super(message2, options);
  }
};
var JWKSMultipleMatchingKeys = class extends JOSEError {
  static {
    __name(this, "JWKSMultipleMatchingKeys");
  }
  [Symbol.asyncIterator] = async function* () {
  };
  static code = "ERR_JWKS_MULTIPLE_MATCHING_KEYS";
  code = "ERR_JWKS_MULTIPLE_MATCHING_KEYS";
  constructor(message2 = "multiple matching keys found in the JSON Web Key Set", options) {
    super(message2, options);
  }
};
var JWKSTimeout = class extends JOSEError {
  static {
    __name(this, "JWKSTimeout");
  }
  static code = "ERR_JWKS_TIMEOUT";
  code = "ERR_JWKS_TIMEOUT";
  constructor(message2 = "request timed out", options) {
    super(message2, options);
  }
};
var JWSSignatureVerificationFailed = class extends JOSEError {
  static {
    __name(this, "JWSSignatureVerificationFailed");
  }
  static code = "ERR_JWS_SIGNATURE_VERIFICATION_FAILED";
  code = "ERR_JWS_SIGNATURE_VERIFICATION_FAILED";
  constructor(message2 = "signature verification failed", options) {
    super(message2, options);
  }
};

// node_modules/jose/dist/webapi/util/base64url.js
var invalid = "The input to be decoded is not correctly encoded.";
function decode(input) {
  try {
    return decodeBase64(typeof input == "string" ? input : decoder.decode(input), true);
  } catch (cause) {
    throw new TypeError(invalid, { cause });
  }
}
__name(decode, "decode");

// node_modules/jose/dist/webapi/lib/validate.js
function isObject(input) {
  if (typeof input != "object" || input === null || Object.prototype.toString.call(input) !== "[object Object]")
    return false;
  const prototype = Object.getPrototypeOf(input);
  return prototype === null || Object.getPrototypeOf(prototype) === null;
}
__name(isObject, "isObject");
function isJwkSet(input) {
  return isObject(input) && Array.isArray(input.keys) && Array.from(input.keys).every(isObject);
}
__name(isJwkSet, "isJwkSet");
function isDisjoint(...headers) {
  const parameters = /* @__PURE__ */ new Set();
  for (const header of headers)
    if (header)
      for (const parameter of Object.keys(header)) {
        if (parameters.has(parameter))
          return false;
        parameters.add(parameter);
      }
  return true;
}
__name(isDisjoint, "isDisjoint");
function decodeBase64url(value, label, ErrorClass) {
  try {
    return decode(value);
  } catch (cause) {
    throw new ErrorClass(`Failed to base64url decode the ${label}`, { cause });
  }
}
__name(decodeBase64url, "decodeBase64url");
function encodeAsciiMember(value, label, ErrorClass) {
  try {
    return encode(value);
  } catch (cause) {
    throw new ErrorClass(`The ${label} is not a valid base64url string`, { cause });
  }
}
__name(encodeAsciiMember, "encodeAsciiMember");
function parseJoseHeader(encodedProtectedHeader, ErrorClass, message2) {
  let parsed;
  try {
    parsed = JSON.parse(strictDecoder.decode(decode(encodedProtectedHeader)));
  } catch (cause) {
    throw new ErrorClass(message2, { cause });
  }
  if (!isObject(parsed))
    throw new ErrorClass(message2);
  return parsed;
}
__name(parseJoseHeader, "parseJoseHeader");
var JWS_RECOGNIZED = { __proto__: null, b64: true };
function validateAlgorithms(option, algorithms) {
  if (algorithms !== void 0 && (!Array.isArray(algorithms) || algorithms.some((s) => typeof s != "string")))
    throw new TypeError(`"${option}" option must be an array of strings`);
  return algorithms === void 0 ? void 0 : new Set(algorithms);
}
__name(validateAlgorithms, "validateAlgorithms");
function validateCrit(Err, recognizedDefault, recognizedOption, protectedHeader, joseHeader) {
  if (joseHeader.crit !== void 0 && protectedHeader?.crit === void 0)
    throw new Err('"crit" (Critical) Header Parameter MUST be integrity protected');
  if (!protectedHeader || protectedHeader.crit === void 0)
    return [];
  if (!Array.isArray(protectedHeader.crit) || protectedHeader.crit.length === 0 || protectedHeader.crit.some((input) => typeof input != "string" || input.length === 0))
    throw new Err('"crit" (Critical) Header Parameter MUST be an array of non-empty strings when present');
  const recognized = recognizedOption === void 0 ? recognizedDefault : { __proto__: null, ...recognizedOption, ...recognizedDefault };
  for (const parameter of protectedHeader.crit) {
    if (!(parameter in recognized))
      throw new JOSENotSupported(`Extension Header Parameter "${parameter}" is not recognized`);
    if (!Object.hasOwn(joseHeader, parameter) || joseHeader[parameter] === void 0)
      throw new Err(`Extension Header Parameter "${parameter}" is missing`);
    if (recognized[parameter] && (!Object.hasOwn(protectedHeader, parameter) || protectedHeader[parameter] === void 0))
      throw new Err(`Extension Header Parameter "${parameter}" MUST be integrity protected`);
  }
  return protectedHeader.crit;
}
__name(validateCrit, "validateCrit");
function validateB64(protectedHeader, extensions) {
  if (extensions.includes("b64")) {
    const b64 = protectedHeader.b64;
    if (typeof b64 != "boolean")
      throw new JWSInvalid('The "b64" (base64url-encode payload) Header Parameter must be a boolean');
    return b64;
  }
  return true;
}
__name(validateB64, "validateB64");

// node_modules/jose/dist/webapi/lib/key.js
var tag = /* @__PURE__ */ __name((key) => key[Symbol.toStringTag], "tag");
var jwkMatchesOp = /* @__PURE__ */ __name((entry, key, usage) => {
  const { alg } = entry;
  if (key.use !== void 0) {
    const expected = usage === "sign" || usage === "verify" ? "sig" : "enc";
    if (key.use !== expected)
      throw new TypeError(`Invalid key for this operation, its "use" must be "${expected}" when present`);
  }
  if (key.alg !== void 0 && key.alg !== alg)
    throw new TypeError(`Invalid key for this operation, its "alg" must be "${alg}" when present`);
  if (Array.isArray(key.key_ops)) {
    const expectedKeyOp = usage === "encrypt" || usage === "decrypt" ? entry.ops?.[usage === "encrypt" ? 0 : 1] : usage;
    if (expectedKeyOp && !key.key_ops.includes(expectedKeyOp))
      throw new TypeError(`Invalid key for this operation, its "key_ops" must include "${expectedKeyOp}" when present`);
  }
}, "jwkMatchesOp");
async function prepareKey(entry, key, usage) {
  const { alg, secret } = entry, requiresPrivateKey = usage === "decrypt" || usage === "sign";
  if (secret && key instanceof Uint8Array)
    return key;
  let normalized, keyObject;
  if (isObject(key)) {
    if (normalized = normalizeJwk(key), typeof normalized.kty != "string")
      throw invalidKeyType(alg, key, secret);
    if (!(secret ? normalized.kty === "oct" && typeof normalized.k == "string" : normalized.kty !== "oct" && (requiresPrivateKey ? normalized.kty === "AKP" && typeof normalized.priv == "string" || typeof normalized.d == "string" : normalized.d === void 0 && normalized.priv === void 0)))
      throw new TypeError(secret ? 'JSON Web Key for symmetric algorithms must have JWK "kty" (Key Type) equal to "oct" and the JWK "k" (Key Value) present' : `JSON Web Key for this operation must be a ${requiresPrivateKey ? "private" : "public"} JWK`);
    if (jwkMatchesOp(entry, normalized, usage), normalized.kty === "oct")
      return decode(normalized.k);
    if (!Object.isFrozen(key)) {
      const { key_ops } = key;
      Array.isArray(key_ops) && Object.freeze(key_ops), Object.freeze(key);
    }
  } else {
    if (!isKeyLike(key))
      throw invalidKeyType(alg, key, secret);
    const expectedType = secret ? "secret" : requiresPrivateKey ? "private" : "public";
    if (key.type !== expectedType && (secret || ["secret", "public", "private"].includes(key.type)))
      throw new TypeError(`${tag(key)} instances must be of type "${expectedType}" for the ${alg} algorithm`);
    if (isCryptoKey(key))
      return key;
    if (keyObject = key, keyObject.type === "secret")
      return keyObject.export();
  }
  cache ||= /* @__PURE__ */ new WeakMap();
  const cacheKey = key;
  let cached = cache.get(cacheKey);
  if (cached?.[alg])
    return cached[alg];
  if (cached || cache.set(cacheKey, cached = {}), keyObject && typeof keyObject.toCryptoKey == "function") {
    const isPublic = keyObject.type === "public", crv = nist[keyObject.asymmetricKeyDetails?.namedCurve], params = entry.resolve?.({ crv, asymmetricKeyType: keyObject.asymmetricKeyType }) ?? entry.subtle;
    return cached[alg] = keyObject.toCryptoKey(params, isPublic, entry.usages[isPublic ? 0 : 1]);
  }
  return normalized ??= keyObject.export({ format: "jwk" }), normalized.alg = alg, cached[alg] = await jwkToKey(entry, normalized);
}
__name(prepareKey, "prepareKey");
var cache;
var nist = {
  __proto__: null,
  prime256v1: "P-256",
  secp384r1: "P-384",
  secp521r1: "P-521"
};
var isCryptoKey = /* @__PURE__ */ __name((key) => {
  if (key?.[Symbol.toStringTag] === "CryptoKey")
    return true;
  try {
    return key instanceof CryptoKey;
  } catch {
    return false;
  }
}, "isCryptoKey");
var isKeyObject = /* @__PURE__ */ __name((key) => key?.[Symbol.toStringTag] === "KeyObject", "isKeyObject");
var isKeyLike = /* @__PURE__ */ __name((key) => isCryptoKey(key) || isKeyObject(key), "isKeyLike");
function message(msg, actual, ...types) {
  if (types.length > 2) {
    const last = types.pop();
    msg += `one of type ${types.join(", ")}, or ${last}.`;
  } else types.length === 2 ? msg += `one of type ${types[0]} or ${types[1]}.` : msg += `of type ${types[0]}.`;
  return actual == null ? msg += ` Received ${actual}` : typeof actual == "function" && actual.name ? msg += ` Received function ${actual.name}` : typeof actual == "object" && actual != null && actual.constructor?.name && (msg += ` Received an instance of ${actual.constructor.name}`), msg;
}
__name(message, "message");
function invalidKeyType(alg, actual, secret) {
  const types = ["CryptoKey", "KeyObject", "JSON Web Key"];
  return secret && types.push("Uint8Array"), new TypeError(message(`Key for the ${alg} algorithm must be `, actual, ...types));
}
__name(invalidKeyType, "invalidKeyType");
var unusable = /* @__PURE__ */ __name((name, prop = "algorithm.name") => new TypeError(`CryptoKey does not support this operation, its ${prop} must be ${name}`), "unusable");
function checkUsage(key, usage) {
  if (usage && !key.usages.includes(usage))
    throw new TypeError(`CryptoKey does not support this operation, its usages must include ${usage}.`);
}
__name(checkUsage, "checkUsage");
function checkModulusLength(alg, key) {
  const { modulusLength } = key.algorithm;
  if (typeof modulusLength != "number" || modulusLength < 2048)
    throw new TypeError(`${alg} requires key modulusLength to be 2048 bits or larger`);
}
__name(checkModulusLength, "checkModulusLength");
function checkCryptoKey(key, expected, usage) {
  const algorithm = key.algorithm;
  if (algorithm.name !== expected.name)
    throw unusable(expected.name);
  if (expected.hash && algorithm.hash?.name !== expected.hash)
    throw unusable(expected.hash, "algorithm.hash");
  if (expected.namedCurve && algorithm.namedCurve !== expected.namedCurve)
    throw unusable(expected.namedCurve, "algorithm.namedCurve");
  if (expected.length !== void 0 && algorithm.length !== expected.length)
    throw unusable(expected.length, "algorithm.length");
  checkUsage(key, usage);
}
__name(checkCryptoKey, "checkCryptoKey");
function snapshotJwk(jwk) {
  return { __proto__: null, ...jwk };
}
__name(snapshotJwk, "snapshotJwk");
function normalizeJwk(jwk) {
  const normalized = snapshotJwk(jwk);
  if (normalized.ext !== void 0 && typeof normalized.ext != "boolean")
    throw new TypeError('"ext" (Extractable) Parameter must be a boolean');
  if (normalized.key_ops !== void 0) {
    const value = normalized.key_ops, keyOps = Array.isArray(value) ? [...value] : void 0;
    if (!keyOps || keyOps.some((operation) => typeof operation != "string") || new Set(keyOps).size !== keyOps.length)
      throw new TypeError('"key_ops" (Key Operations) Parameter must be an array of unique strings');
    normalized.key_ops = keyOps;
  }
  return normalized;
}
__name(normalizeJwk, "normalizeJwk");
async function jwkToKey(entry, jwk, extractable) {
  if (!entry.kty.includes(jwk.kty))
    throw new JOSENotSupported('Invalid or unsupported JWK "alg" (Algorithm) Parameter value');
  const algorithm = entry.resolve?.({ kty: jwk.kty, crv: jwk.crv }) ?? entry.subtle, isPrivate = !!(jwk.d || jwk.priv), keyData = { ...jwk, ext: extractable ?? jwk.ext };
  return keyData.kty !== "AKP" && delete keyData.alg, delete keyData.use, crypto.subtle.importKey("jwk", keyData, algorithm, keyData.ext ?? !isPrivate, jwk.key_ops ?? entry.usages[isPrivate ? 1 : 0]);
}
__name(jwkToKey, "jwkToKey");
async function rawKey(key, expected, usage, extractable = false) {
  return key instanceof Uint8Array && (key = await crypto.subtle.importKey("raw", key, expected, extractable, [usage])), checkCryptoKey(key, expected, usage), key;
}
__name(rawKey, "rawKey");

// node_modules/jose/dist/webapi/lib/key_descriptor.js
function table(entries) {
  const out = { __proto__: null };
  for (const alg in entries)
    out[alg] = { ...entries[alg], alg };
  return out;
}
__name(table, "table");

// node_modules/jose/dist/webapi/lib/jws_algorithms.js
var sig = [["verify"], ["sign"]];
function hmac(bits) {
  const subtle = { name: "HMAC", hash: `SHA-${bits}` };
  return { kty: ["oct"], secret: true, subtle, signing: subtle, usages: sig };
}
__name(hmac, "hmac");
function rsa(bits, saltLength) {
  const subtle = { name: saltLength ? "RSA-PSS" : "RSASSA-PKCS1-v1_5", hash: `SHA-${bits}` };
  return {
    kty: ["RSA"],
    subtle,
    signing: saltLength ? { ...subtle, saltLength } : subtle,
    usages: sig,
    minRsaBits: 2048
  };
}
__name(rsa, "rsa");
function ecdsa(crv, bits) {
  return {
    kty: ["EC"],
    crv,
    subtle: { name: "ECDSA", namedCurve: crv },
    signing: { name: "ECDSA", hash: `SHA-${bits}` },
    usages: sig
  };
}
__name(ecdsa, "ecdsa");
function eddsa() {
  const subtle = { name: "Ed25519" };
  return {
    kty: ["OKP"],
    crv: "Ed25519",
    subtle,
    signing: subtle,
    usages: sig
  };
}
__name(eddsa, "eddsa");
function mldsa(parameterSet) {
  const subtle = { name: `ML-DSA-${parameterSet}` };
  return {
    kty: ["AKP"],
    subtle,
    signing: subtle,
    usages: sig
  };
}
__name(mldsa, "mldsa");
var JWS = table({
  HS256: hmac(256),
  HS384: hmac(384),
  HS512: hmac(512),
  RS256: rsa(256),
  RS384: rsa(384),
  RS512: rsa(512),
  PS256: rsa(256, 32),
  PS384: rsa(384, 48),
  PS512: rsa(512, 64),
  ES256: ecdsa("P-256", 256),
  ES384: ecdsa("P-384", 384),
  ES512: ecdsa("P-521", 512),
  EdDSA: eddsa(),
  Ed25519: eddsa(),
  "ML-DSA-44": mldsa(44),
  "ML-DSA-65": mldsa(65),
  "ML-DSA-87": mldsa(87)
});
function jwsAlgorithm(alg) {
  const entry = typeof alg == "string" ? JWS[alg] : void 0;
  if (!entry)
    throw new JOSENotSupported(`alg ${alg} is not supported either by JOSE or your javascript runtime`);
  return entry;
}
__name(jwsAlgorithm, "jwsAlgorithm");

// node_modules/jose/dist/webapi/lib/jws_verify.js
function prepareVerify(options) {
  return [options && validateAlgorithms("algorithms", options.algorithms), options?.crit];
}
__name(prepareVerify, "prepareVerify");
function parseProtectedHeader(encodedProtectedHeader) {
  return encodedProtectedHeader === void 0 ? {} : parseJoseHeader(encodedProtectedHeader, JWSInvalid, "JWS Protected Header is invalid");
}
__name(parseProtectedHeader, "parseProtectedHeader");
function encodeCompactUnencodedPayload(payload) {
  try {
    return encode(payload);
  } catch (cause) {
    throw new JWSInvalid("JWS Compact Serialization payload must use only ASCII characters", {
      cause
    });
  }
}
__name(encodeCompactUnencodedPayload, "encodeCompactUnencodedPayload");
async function verifySignature(jws, shared, key, encodeUnencodedPayload, parsedProtected) {
  const { protected: encodedProtectedHeader, header, payload: inputPayload } = jws, protectedHeader = parsedProtected ?? parseProtectedHeader(encodedProtectedHeader);
  if (!isDisjoint(protectedHeader, header))
    throw new JWSInvalid("JWS Protected and JWS Unprotected Header Parameter names must be disjoint");
  const joseHeader = { ...protectedHeader, ...header }, b64 = validateB64(protectedHeader, validateCrit(JWSInvalid, JWS_RECOGNIZED, shared[1], protectedHeader, joseHeader)), { alg } = joseHeader;
  if (typeof alg != "string" || !alg)
    throw new JWSInvalid('JWS "alg" (Algorithm) Header Parameter missing or invalid');
  if (shared[0] && !shared[0].has(alg))
    throw new JOSEAlgNotAllowed('"alg" (Algorithm) Header Parameter value not allowed');
  if (b64) {
    if (typeof inputPayload != "string")
      throw new JWSInvalid("JWS Payload must be a string");
  } else if (typeof inputPayload != "string" && !(inputPayload instanceof Uint8Array))
    throw new JWSInvalid("JWS Payload must be a string or an Uint8Array instance");
  const signingPayload = b64 || typeof inputPayload != "string" ? inputPayload : encodeUnencodedPayload(inputPayload);
  let resolvedKey = false;
  typeof key == "function" && (key = await key(protectedHeader, jws), resolvedKey = true);
  const entry = jwsAlgorithm(alg), signingInput = concat(encodedProtectedHeader !== void 0 ? encode(encodedProtectedHeader) : new Uint8Array(), encode("."), typeof signingPayload == "string" ? shared[2] ??= encodeAsciiMember(signingPayload, "payload", JWSInvalid) : signingPayload), signature = decodeBase64url(jws.signature, "signature", JWSInvalid), verificationKey = await prepareKey(entry, key, "verify"), cryptoKey = await rawKey(verificationKey, entry.subtle, "verify");
  entry.minRsaBits && checkModulusLength(entry.alg, cryptoKey);
  let verified = false;
  try {
    verified = await crypto.subtle.verify(entry.signing, cryptoKey, signature, signingInput);
  } catch (cause) {
    throw new JWSSignatureVerificationFailed(void 0, { cause });
  }
  if (!verified)
    throw new JWSSignatureVerificationFailed();
  const result = { payload: typeof signingPayload == "string" ? decodeBase64url(signingPayload, "payload", JWSInvalid) : signingPayload };
  return encodedProtectedHeader !== void 0 && (result.protectedHeader = protectedHeader), header !== void 0 && (result.unprotectedHeader = header), resolvedKey ? [{ ...result, key: verificationKey }, b64] : [result, b64];
}
__name(verifySignature, "verifySignature");
async function verifyCompact(jws, shared, key) {
  if (jws instanceof Uint8Array && (jws = decoder.decode(jws)), typeof jws != "string")
    throw new JWSInvalid("Compact JWS must be a string or Uint8Array");
  const { 0: protectedHeader, 1: payload, 2: signature, length } = jws.split(".");
  if (length !== 3)
    throw new JWSInvalid("Invalid Compact JWS");
  return verifySignature({ payload, protected: protectedHeader, signature }, shared, key, encodeCompactUnencodedPayload);
}
__name(verifyCompact, "verifyCompact");

// node_modules/jose/dist/webapi/lib/jwt_claims_set.js
var epoch = /* @__PURE__ */ __name((date) => Math.floor(date.getTime() / 1e3), "epoch");
var multipliers = {
  s: 1,
  m: 60,
  h: 3600,
  d: 86400,
  w: 604800,
  y: 31557600
};
var REGEX = /^(\+|\-)? ?(\d+|\d+\.\d+) ?(seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|w|years?|yrs?|y)(?: (ago|from now))?$/i;
var checkFailed = "check_failed";
function invalidDuration() {
  throw new TypeError("Invalid time period format");
}
__name(invalidDuration, "invalidDuration");
function secs(str) {
  typeof str != "string" && invalidDuration();
  const matched = REGEX.exec(str);
  (!matched || matched[4] && matched[1]) && invalidDuration();
  const value = parseFloat(matched[2]), durationSeconds = Math.round(value * multipliers[matched[3][0].toLowerCase()]);
  return Number.isFinite(durationSeconds) || invalidDuration(), matched[1] === "-" || matched[4] === "ago" ? -durationSeconds : durationSeconds;
}
__name(secs, "secs");
function validateInput(label, input) {
  if (!Number.isFinite(input))
    throw new TypeError(`Invalid ${label} input`);
  return input;
}
__name(validateInput, "validateInput");
var normalizeTyp = /* @__PURE__ */ __name((value) => {
  const normalized = value.toLowerCase();
  return value.includes("/") ? normalized : `application/${normalized}`;
}, "normalizeTyp");
var checkAudiencePresence = /* @__PURE__ */ __name((audPayload, audOption) => typeof audPayload == "string" ? audOption.includes(audPayload) : Array.isArray(audPayload) ? audOption.some((aud) => audPayload.includes(aud)) : false, "checkAudiencePresence");
function validateNumericDate(claimsSet, claim, required = false) {
  const value = claimsSet[claim];
  if (!(value === void 0 && !required)) {
    if (typeof value != "number")
      throw new JWTClaimValidationFailed(`"${claim}" claim must be a number`, claimsSet, claim, "invalid");
    return value;
  }
}
__name(validateNumericDate, "validateNumericDate");
function unexpectedClaim(claimsSet, claim) {
  throw new JWTClaimValidationFailed(`unexpected "${claim}" claim value`, claimsSet, claim, checkFailed);
}
__name(unexpectedClaim, "unexpectedClaim");
function validateClaimsSet(protectedHeader, claimsSetBytes, options = {}) {
  let claimsSet;
  try {
    claimsSet = JSON.parse(strictDecoder.decode(claimsSetBytes));
  } catch (cause) {
    throw new JWTInvalid("JWT Claims Set must be a top-level JSON object", { cause });
  }
  if (!isObject(claimsSet))
    throw new JWTInvalid("JWT Claims Set must be a top-level JSON object");
  const { typ } = options;
  if (typ !== void 0 && (typeof protectedHeader.typ != "string" || normalizeTyp(protectedHeader.typ) !== normalizeTyp(typ)))
    throw new JWTClaimValidationFailed('unexpected "typ" JWT header value', claimsSet, "typ", checkFailed);
  const { requiredClaims = [], issuer, subject, audience, maxTokenAge } = options, presenceCheck = [...requiredClaims];
  maxTokenAge !== void 0 && presenceCheck.push("iat"), audience !== void 0 && presenceCheck.push("aud"), subject !== void 0 && presenceCheck.push("sub"), issuer !== void 0 && presenceCheck.push("iss");
  for (const claim of new Set(presenceCheck.reverse()))
    if (!Object.hasOwn(claimsSet, claim))
      throw new JWTClaimValidationFailed(`missing required "${claim}" claim`, claimsSet, claim, "missing");
  issuer !== void 0 && !(Array.isArray(issuer) ? issuer : [issuer]).includes(claimsSet.iss) && unexpectedClaim(claimsSet, "iss"), subject !== void 0 && claimsSet.sub !== subject && unexpectedClaim(claimsSet, "sub"), audience !== void 0 && !checkAudiencePresence(claimsSet.aud, typeof audience == "string" ? [audience] : audience) && unexpectedClaim(claimsSet, "aud");
  const { clockTolerance } = options;
  let tolerance = 0;
  if (typeof clockTolerance == "string")
    tolerance = secs(clockTolerance);
  else if (clockTolerance !== void 0) {
    if (typeof clockTolerance != "number")
      throw new TypeError("Invalid clockTolerance option type");
    tolerance = clockTolerance;
  }
  if (validateInput("clockTolerance option", tolerance), tolerance < 0)
    throw new TypeError("Invalid clockTolerance option input");
  const { currentDate } = options, now = validateInput("currentDate option", epoch(currentDate === void 0 ? /* @__PURE__ */ new Date() : currentDate)), iat = validateNumericDate(claimsSet, "iat", maxTokenAge !== void 0), nbf = validateNumericDate(claimsSet, "nbf");
  if (nbf !== void 0 && nbf > now + tolerance)
    throw new JWTClaimValidationFailed('"nbf" claim timestamp check failed', claimsSet, "nbf", checkFailed);
  const exp = validateNumericDate(claimsSet, "exp");
  if (exp !== void 0 && exp <= now - tolerance)
    throw new JWTExpired('"exp" claim timestamp check failed', claimsSet, "exp", checkFailed);
  if (maxTokenAge !== void 0) {
    const age = now - iat, max = validateInput("maxTokenAge option", typeof maxTokenAge == "number" ? maxTokenAge : secs(maxTokenAge));
    if (max < 0)
      throw new TypeError("Invalid maxTokenAge option input");
    if (age - tolerance > max)
      throw new JWTExpired('"iat" claim timestamp check failed (too far in the past)', claimsSet, "iat", checkFailed);
    if (age < -tolerance)
      throw new JWTClaimValidationFailed('"iat" claim timestamp check failed (it should be in the past)', claimsSet, "iat", checkFailed);
  }
  return claimsSet;
}
__name(validateClaimsSet, "validateClaimsSet");

// node_modules/jose/dist/webapi/jwt/verify.js
async function jwtVerify(jwt, key, options) {
  const [verified, b64] = await verifyCompact(jwt, prepareVerify(options), key);
  if (!b64)
    throw new JWTInvalid("JWTs MUST NOT use unencoded payload");
  const payload = validateClaimsSet(verified.protectedHeader, verified.payload, options);
  return { ...verified, payload };
}
__name(jwtVerify, "jwtVerify");

// node_modules/jose/dist/webapi/jwks/local.js
function isUsableJWK(jwk, entry, alg, kid) {
  const { kty, key_ops: keyOps, ext, kid: jwkKid, alg: jwkAlg, use, crv } = jwk;
  return (ext === void 0 || typeof ext == "boolean") && (keyOps === void 0 || Array.isArray(keyOps) && keyOps.every((operation, index) => typeof operation == "string" && keyOps.indexOf(operation) === index) && keyOps.includes("verify")) && entry.kty.includes(kty) && (kid === void 0 || typeof kid == "string" && kid === jwkKid) && (jwkAlg === void 0 ? kty !== "AKP" : alg === jwkAlg) && (use === void 0 || use === "sig") && (!entry.crv || crv === entry.crv);
}
__name(isUsableJWK, "isUsableJWK");
async function importWithAlgCache(cache2, jwk, entry) {
  const cached = cache2.get(jwk) || cache2.set(jwk, {}).get(jwk), { alg } = entry;
  if (cached[alg] === void 0) {
    const pending = jwkToKey(entry, jwk, true).then((key) => {
      if (key.type !== "public")
        throw new JWKSInvalid("JSON Web Key Set members must be public keys");
      return cached[alg] = key, key;
    }).catch((error) => {
      throw cached[alg] === pending && delete cached[alg], error;
    });
    cached[alg] = pending;
  }
  return cached[alg];
}
__name(importWithAlgCache, "importWithAlgCache");
function createLocalJWKSet(jwks) {
  let snapshot;
  try {
    snapshot = structuredClone(jwks);
  } catch (cause) {
    throw new JWKSInvalid("JSON Web Key Set malformed", { cause });
  }
  if (!isJwkSet(snapshot))
    throw new JWKSInvalid("JSON Web Key Set malformed");
  const metadata = snapshot.keys.map((jwk) => {
    const normalized = snapshotJwk(jwk);
    return Array.isArray(normalized.key_ops) && (normalized.key_ops = [...normalized.key_ops]), normalized;
  }), cached = /* @__PURE__ */ new WeakMap();
  return Object.defineProperty(async (protectedHeader, token) => {
    const { alg, kid } = { ...protectedHeader, ...token?.header }, entry = typeof alg == "string" ? JWS[alg] : void 0;
    if (!entry || entry.secret)
      throw new JOSENotSupported('Unsupported "alg" value for a JSON Web Key Set');
    const candidates = snapshot.keys.filter((_, index) => isUsableJWK(metadata[index], entry, alg, kid)), { 0: jwk, length } = candidates;
    if (!length)
      throw new JWKSNoMatchingKey();
    if (length !== 1) {
      const error = new JWKSMultipleMatchingKeys();
      throw error[Symbol.asyncIterator] = async function* () {
        for (const jwk2 of candidates)
          try {
            yield await importWithAlgCache(cached, jwk2, entry);
          } catch {
          }
      }, error;
    }
    return importWithAlgCache(cached, jwk, entry);
  }, "jwks", {
    value: /* @__PURE__ */ __name(() => structuredClone(snapshot), "value")
  });
}
__name(createLocalJWKSet, "createLocalJWKSet");

// node_modules/jose/dist/webapi/jwks/remote.js
function isCloudflareWorkers() {
  return typeof WebSocketPair < "u" || typeof navigator < "u" && true || typeof EdgeRuntime < "u" && EdgeRuntime === "vercel";
}
__name(isCloudflareWorkers, "isCloudflareWorkers");
var USER_AGENT;
(typeof navigator > "u" || !"Cloudflare-Workers"?.startsWith?.("Mozilla/5.0 ")) && (USER_AGENT = "jose/v6.2.17");
var customFetch = /* @__PURE__ */ Symbol();
async function fetchJwks(url, headers, signal, fetchImpl = fetch) {
  const response = await fetchImpl(url, {
    method: "GET",
    signal,
    redirect: "manual",
    headers
  }).catch((err) => {
    throw err.name === "TimeoutError" ? new JWKSTimeout(void 0, { cause: err }) : err;
  });
  if (response.status !== 200)
    throw new JOSEError("Expected 200 OK from the JSON Web Key Set HTTP response");
  try {
    return await response.json();
  } catch (cause) {
    throw new JOSEError("Failed to parse the JSON Web Key Set HTTP response as JSON", { cause });
  }
}
__name(fetchJwks, "fetchJwks");
var jwksCache = /* @__PURE__ */ Symbol();
function isFreshFor(timestamp, duration) {
  return Number.isFinite(timestamp) && Date.now() < timestamp + duration;
}
__name(isFreshFor, "isFreshFor");
function validateDuration(value, fallback, option) {
  if (Number.isNaN(value))
    throw new TypeError(`"${option}" option must not be NaN`);
  if (typeof value == "number" && value < 0)
    throw new TypeError(`"${option}" option must not be negative`);
  return typeof value == "number" ? value : fallback;
}
__name(validateDuration, "validateDuration");
function createRemoteJWKSet(url, options) {
  if (!(url instanceof URL))
    throw new TypeError("url must be an instance of URL");
  const href = new URL(url.href).href, opts = options ?? {}, timeoutOption = opts.timeoutDuration;
  if (typeof timeoutOption == "number" && (!Number.isInteger(timeoutOption) || timeoutOption < 0))
    throw new TypeError('"timeoutDuration" option must be a non-negative integer');
  const timeoutDuration = typeof timeoutOption == "number" ? timeoutOption : 5e3, cooldownDuration = validateDuration(opts.cooldownDuration, 3e4, "cooldownDuration"), cacheMaxAge = validateDuration(opts.cacheMaxAge, 6e5, "cacheMaxAge"), headers = new Headers(opts.headers);
  USER_AGENT && !headers.has("User-Agent") && headers.set("User-Agent", USER_AGENT), headers.has("accept") || headers.set("accept", "application/json, application/jwk-set+json");
  const fetchImpl = opts[customFetch], cache2 = opts[jwksCache];
  let jwksTimestamp, pendingFetch, reloadSequence = 0, appliedSequence = 0, local;
  if (cache2 && typeof cache2 == "object") {
    const { uat, jwks } = cache2;
    isFreshFor(uat, cacheMaxAge) && isJwkSet(jwks) && (jwksTimestamp = uat, local = createLocalJWKSet(jwks));
  }
  const reload = /* @__PURE__ */ __name(async () => {
    if (pendingFetch && isCloudflareWorkers() && (pendingFetch = void 0), !pendingFetch) {
      const sequence = ++reloadSequence, current = pendingFetch = fetchJwks(href, headers, AbortSignal.timeout(timeoutDuration), fetchImpl).then((json) => {
        const next = createLocalJWKSet(json);
        if (sequence <= appliedSequence)
          return;
        local = next;
        const updatedAt = Date.now();
        cache2 && (cache2.uat = updatedAt, cache2.jwks = json), jwksTimestamp = updatedAt, appliedSequence = sequence;
      }).finally(() => {
        pendingFetch === current && (pendingFetch = void 0);
      });
    }
    await pendingFetch;
  }, "reload");
  return Object.defineProperties(async (protectedHeader, token) => {
    (!local || !isFreshFor(jwksTimestamp, cacheMaxAge)) && await reload();
    try {
      return await local(protectedHeader, token);
    } catch (err) {
      if (err instanceof JWKSNoMatchingKey && !isFreshFor(jwksTimestamp, cooldownDuration))
        return await reload(), local(protectedHeader, token);
      throw err;
    }
  }, {
    coolingDown: {
      get: /* @__PURE__ */ __name(() => isFreshFor(jwksTimestamp, cooldownDuration), "get"),
      enumerable: true
    },
    fresh: {
      get: /* @__PURE__ */ __name(() => isFreshFor(jwksTimestamp, cacheMaxAge), "get"),
      enumerable: true
    },
    reload: {
      value: reload,
      enumerable: true
    },
    reloading: {
      get: /* @__PURE__ */ __name(() => !!pendingFetch, "get"),
      enumerable: true
    },
    jwks: {
      value: /* @__PURE__ */ __name(() => local?.jwks(), "value"),
      enumerable: true
    }
  });
}
__name(createRemoteJWKSet, "createRemoteJWKSet");

// package.json
var package_default = {
  name: "personal-budget",
  version: "1.40.0",
  private: true,
  type: "module",
  scripts: {
    dev: "vite",
    "dev:api": "wrangler dev --port 8787",
    build: "tsc --noEmit && vite build",
    deploy: "npm run build && wrangler deploy --config instances/appfinancialdashboard.jsonc",
    "db:migrate:local": "wrangler d1 migrations apply budget-db --local",
    "db:migrate:remote": "wrangler d1 migrations apply budget-db --remote --config instances/appfinancialdashboard.jsonc",
    typecheck: "tsc --noEmit",
    release: "node scripts/release.mjs",
    setup: "node scripts/setup.mjs",
    "update-instance": "node scripts/update-instance.mjs",
    "rename-instance": "node scripts/rename-instance.mjs",
    "landing-instance": "node scripts/landing-instance.mjs",
    "signup-instance": "node scripts/signup-instance.mjs"
  },
  dependencies: {
    hono: "^4.13.19",
    jose: "^6.2.17",
    react: "^19.3.1",
    "react-dom": "^19.3.1"
  },
  devDependencies: {
    "@cloudflare/workers-types": "^5.20261117.1",
    "@types/react": "^19.3.0",
    "@types/react-dom": "^19.3.0",
    "@vitejs/plugin-react": "^6.3.0",
    typescript: "^7.0.2",
    vite: "^8.3.8",
    wrangler: "^4.164.0"
  }
};

// src/client/releaseKey.ts
var RELEASE_PUBLIC_KEY = {
  kty: "EC",
  crv: "P-256",
  x: "BTBTjB0jIVzNvgThNu8OcT5RiHlvdv_354tioJ_WgbU",
  y: "i22IFumcO0ggFpspyJ7NB4egnmrwU-BTPJhFZ4WX5e4"
};

// src/client/ru/addsections.ts
var addsections = {
  "Add a category": "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044E",
  "Add a bank account": "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0431\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0439 \u0441\u0447\u0451\u0442"
};

// src/client/ru/analysis.ts
var analysis = {
  "Expenses, Income and Cashflow": "\u0420\u0430\u0441\u0445\u043E\u0434\u044B, \u0434\u043E\u0445\u043E\u0434\u044B \u0438 \u0434\u0435\u043D\u0435\u0436\u043D\u044B\u0439 \u043F\u043E\u0442\u043E\u043A"
};

// src/client/ru/estimates.ts
var estimates = {
  "Estimated Monthly Income": "\u041E\u0440\u0438\u0435\u043D\u0442\u0438\u0440\u043E\u0432\u043E\u0447\u043D\u044B\u0439 \u0434\u043E\u0445\u043E\u0434 \u0432 \u043C\u0435\u0441\u044F\u0446",
  "Estimated Monthly Expenses": "\u041E\u0440\u0438\u0435\u043D\u0442\u0438\u0440\u043E\u0432\u043E\u0447\u043D\u044B\u0435 \u0440\u0430\u0441\u0445\u043E\u0434\u044B \u0432 \u043C\u0435\u0441\u044F\u0446",
  "The Estimated monthly total of the Earnings tab: what you expect to receive in an average month.": "\xAB\u041E\u0440\u0438\u0435\u043D\u0442\u0438\u0440\u043E\u0432\u043E\u0447\u043D\u044B\u0439 \u0438\u0442\u043E\u0433 \u0437\u0430 \u043C\u0435\u0441\u044F\u0446\xBB \u0441 \u0432\u043A\u043B\u0430\u0434\u043A\u0438 \xAB\u0417\u0430\u0440\u0430\u0431\u043E\u0442\u043E\u043A\xBB: \u0441\u043A\u043E\u043B\u044C\u043A\u043E \u0432\u044B \u043E\u0436\u0438\u0434\u0430\u0435\u0442\u0435 \u043F\u043E\u043B\u0443\u0447\u0430\u0442\u044C \u0432 \u0441\u0440\u0435\u0434\u043D\u0438\u0439 \u043C\u0435\u0441\u044F\u0446."
};

// src/client/ru/futurestart.ts
var futurestart = {
  "Not included: payments that start after this month and payments that have already ended.": "\u041D\u0435 \u0443\u0447\u0438\u0442\u044B\u0432\u0430\u044E\u0442\u0441\u044F: \u043F\u043B\u0430\u0442\u0435\u0436\u0438, \u043A\u043E\u0442\u043E\u0440\u044B\u0435 \u043D\u0430\u0447\u043D\u0443\u0442\u0441\u044F \u043F\u043E\u0441\u043B\u0435 \u044D\u0442\u043E\u0433\u043E \u043C\u0435\u0441\u044F\u0446\u0430, \u0438 \u043F\u043B\u0430\u0442\u0435\u0436\u0438, \u043A\u043E\u0442\u043E\u0440\u044B\u0435 \u0443\u0436\u0435 \u0437\u0430\u043A\u043E\u043D\u0447\u0438\u043B\u0438\u0441\u044C.",
  "The Total per month of the Spendings tab: what your recurring payments add up to in an average month (payments that start after this month and payments that have ended are not included).": "\xAB\u0418\u0442\u043E\u0433\u043E \u0432 \u043C\u0435\u0441\u044F\u0446\xBB \u0441 \u0432\u043A\u043B\u0430\u0434\u043A\u0438 \xAB\u0422\u0440\u0430\u0442\u044B\xBB: \u0432\u043E \u0447\u0442\u043E \u0441\u043A\u043B\u0430\u0434\u044B\u0432\u0430\u044E\u0442\u0441\u044F \u0432\u0430\u0448\u0438 \u0440\u0435\u0433\u0443\u043B\u044F\u0440\u043D\u044B\u0435 \u043F\u043B\u0430\u0442\u0435\u0436\u0438 \u0432 \u0441\u0440\u0435\u0434\u043D\u0438\u0439 \u043C\u0435\u0441\u044F\u0446 (\u043F\u043B\u0430\u0442\u0435\u0436\u0438, \u043A\u043E\u0442\u043E\u0440\u044B\u0435 \u043D\u0430\u0447\u043D\u0443\u0442\u0441\u044F \u043F\u043E\u0441\u043B\u0435 \u044D\u0442\u043E\u0433\u043E \u043C\u0435\u0441\u044F\u0446\u0430, \u0438 \u0437\u0430\u043A\u043E\u043D\u0447\u0438\u0432\u0448\u0438\u0435\u0441\u044F \u043F\u043B\u0430\u0442\u0435\u0436\u0438 \u043D\u0435 \u0443\u0447\u0438\u0442\u044B\u0432\u0430\u044E\u0442\u0441\u044F)."
};

// src/client/ru/labels.ts
var labels = {
  "Dashboard": "\u041F\u0430\u043D\u0435\u043B\u044C",
  "Earnings": "\u0417\u0430\u0440\u0430\u0431\u043E\u0442\u043E\u043A",
  "Spendings": "\u0422\u0440\u0430\u0442\u044B",
  "Loans Info": "\u041A\u0440\u0435\u0434\u0438\u0442\u044B",
  "User Guide": "\u0420\u0443\u043A\u043E\u0432\u043E\u0434\u0441\u0442\u0432\u043E",
  "Pages": "\u0421\u0442\u0440\u0430\u043D\u0438\u0446\u044B",
  "Language": "\u042F\u0437\u044B\u043A",
  "Colour theme": "\u0426\u0432\u0435\u0442\u043E\u0432\u0430\u044F \u0442\u0435\u043C\u0430",
  "Slate & Teal": "\u0421\u043B\u0430\u043D\u0435\u0446 \u0438 \u0431\u0438\u0440\u044E\u0437\u0430",
  "Warm Sand & Forest": "\u0422\u0451\u043F\u043B\u044B\u0439 \u043F\u0435\u0441\u043E\u043A \u0438 \u043B\u0435\u0441",
  "Midnight (dark)": "\u041F\u043E\u043B\u043D\u043E\u0447\u044C (\u0442\u0451\u043C\u043D\u0430\u044F)",
  "Signed in as": "\u0412\u044B \u0432\u043E\u0448\u043B\u0438 \u043A\u0430\u043A",
  "Sign out": "\u0412\u044B\u0439\u0442\u0438",
  "Days": "\u0414\u043D\u0438",
  "Weeks": "\u041D\u0435\u0434\u0435\u043B\u0438",
  "Months": "\u041C\u0435\u0441\u044F\u0446\u044B",
  "month": "\u043C\u0435\u0441\u044F\u0446",
  "week": "\u043D\u0435\u0434\u0435\u043B\u044F",
  "day": "\u0434\u0435\u043D\u044C",
  "months": "\u043C\u0435\u0441\u044F\u0446\u044B",
  "weeks": "\u043D\u0435\u0434\u0435\u043B\u0438",
  "days": "\u0434\u043D\u0438",
  "Month": "\u041C\u0435\u0441\u044F\u0446",
  "Week": "\u041D\u0435\u0434\u0435\u043B\u044F",
  "Day": "\u0414\u0435\u043D\u044C",
  "Weekly": "\u041A\u0430\u0436\u0434\u0443\u044E \u043D\u0435\u0434\u0435\u043B\u044E",
  "Every 2 weeks": "\u0420\u0430\u0437 \u0432 2 \u043D\u0435\u0434\u0435\u043B\u0438",
  "Twice a month": "\u0414\u0432\u0430\u0436\u0434\u044B \u0432 \u043C\u0435\u0441\u044F\u0446",
  "Monthly": "\u0415\u0436\u0435\u043C\u0435\u0441\u044F\u0447\u043D\u043E",
  "Quarterly": "\u0415\u0436\u0435\u043A\u0432\u0430\u0440\u0442\u0430\u043B\u044C\u043D\u043E",
  "Twice a year": "\u0414\u0432\u0430\u0436\u0434\u044B \u0432 \u0433\u043E\u0434",
  "Yearly": "\u0415\u0436\u0435\u0433\u043E\u0434\u043D\u043E",
  "Every 2 years": "\u0420\u0430\u0437 \u0432 2 \u0433\u043E\u0434\u0430",
  "Every 3 years": "\u0420\u0430\u0437 \u0432 3 \u0433\u043E\u0434\u0430",
  "Frequency": "\u041F\u0435\u0440\u0438\u043E\u0434\u0438\u0447\u043D\u043E\u0441\u0442\u044C",
  "Expenses Categories": "\u041A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438 \u0440\u0430\u0441\u0445\u043E\u0434\u043E\u0432",
  "Add": "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C",
  "Add a loan": "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u043A\u0440\u0435\u0434\u0438\u0442",
  "Add a recurring payment": "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0440\u0435\u0433\u0443\u043B\u044F\u0440\u043D\u044B\u0439 \u043F\u043B\u0430\u0442\u0451\u0436",
  "Add category": "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044E",
  "Add income source": "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A \u0434\u043E\u0445\u043E\u0434\u0430",
  "Add new account\u2026": "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u043D\u043E\u0432\u044B\u0439 \u0441\u0447\u0451\u0442\u2026",
  "Add new category\u2026": "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u043D\u043E\u0432\u0443\u044E \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044E\u2026",
  "Add transactions": "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438",
  "Import transactions": "\u0418\u043C\u043F\u043E\u0440\u0442 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0439",
  "Account": "\u0421\u0447\u0451\u0442",
  "Account flow": "\u0414\u0432\u0438\u0436\u0435\u043D\u0438\u0435 \u043F\u043E \u0441\u0447\u0451\u0442\u0443",
  "Account name": "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0441\u0447\u0451\u0442\u0430",
  "Account shown in the chart": "\u0421\u0447\u0451\u0442 \u043D\u0430 \u0433\u0440\u0430\u0444\u0438\u043A\u0435",
  "Account type": "\u0422\u0438\u043F \u0441\u0447\u0451\u0442\u0430",
  "Account type name": "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0442\u0438\u043F\u0430 \u0441\u0447\u0451\u0442\u0430",
  "Account types": "\u0422\u0438\u043F\u044B \u0441\u0447\u0435\u0442\u043E\u0432",
  "All accounts": "\u0412\u0441\u0435 \u0441\u0447\u0435\u0442\u0430",
  "All categories": "\u0412\u0441\u0435 \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438",
  "All ({n})": "\u0412\u0441\u0435 ({n})",
  "Amount": "\u0421\u0443\u043C\u043C\u0430",
  "Annual summary": "\u0413\u043E\u0434\u043E\u0432\u0430\u044F \u0441\u0432\u043E\u0434\u043A\u0430",
  "Total year Income": "\u0414\u043E\u0445\u043E\u0434 \u0437\u0430 \u0433\u043E\u0434, \u0432\u0441\u0435\u0433\u043E",
  "Total year expenses": "\u0420\u0430\u0441\u0445\u043E\u0434\u044B \u0437\u0430 \u0433\u043E\u0434, \u0432\u0441\u0435\u0433\u043E",
  "Total year saldo": "\u0421\u0430\u043B\u044C\u0434\u043E \u0437\u0430 \u0433\u043E\u0434, \u0432\u0441\u0435\u0433\u043E",
  "Average monthly income of the year": "\u0421\u0440\u0435\u0434\u043D\u0438\u0439 \u043C\u0435\u0441\u044F\u0447\u043D\u044B\u0439 \u0434\u043E\u0445\u043E\u0434 \u0437\u0430 \u0433\u043E\u0434",
  "Average monthly expenses of the year": "\u0421\u0440\u0435\u0434\u043D\u0438\u0435 \u043C\u0435\u0441\u044F\u0447\u043D\u044B\u0435 \u0440\u0430\u0441\u0445\u043E\u0434\u044B \u0437\u0430 \u0433\u043E\u0434",
  "Average monthly saldo of the year": "\u0421\u0440\u0435\u0434\u043D\u0435\u0435 \u043C\u0435\u0441\u044F\u0447\u043D\u043E\u0435 \u0441\u0430\u043B\u044C\u0434\u043E \u0437\u0430 \u0433\u043E\u0434",
  "Total fact": "\u0412\u0441\u0435\u0433\u043E (\u0444\u0430\u043A\u0442)",
  "Balance": "\u0411\u0430\u043B\u0430\u043D\u0441",
  "Bank Account": "\u0411\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0439 \u0441\u0447\u0451\u0442",
  "Bank account": "\u0411\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0439 \u0441\u0447\u0451\u0442",
  "Bank accounts": "\u0411\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0435 \u0441\u0447\u0435\u0442\u0430",
  "Cancel": "\u041E\u0442\u043C\u0435\u043D\u0430",
  "Save": "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C",
  "Saving\u2026": "\u0421\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u0435\u2026",
  "Close": "\u0417\u0430\u043A\u0440\u044B\u0442\u044C",
  "Cash accounts": "\u041D\u0430\u043B\u0438\u0447\u043D\u044B\u0435 \u0441\u0447\u0435\u0442\u0430",
  "Savings": "\u041D\u0430\u043A\u043E\u043F\u043B\u0435\u043D\u0438\u044F",
  "Cashflow": "\u0414\u0435\u043D\u0435\u0436\u043D\u044B\u0439 \u043F\u043E\u0442\u043E\u043A",
  "Categories": "\u041A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438",
  "Category": "\u041A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F",
  "Category name": "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438",
  "Subcategories": "\u041F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438",
  "Subcategory": "\u041F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F",
  "Subcategory name": "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438",
  "Uncategorized": "\u0411\u0435\u0437 \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438",
  "No subcategory": "\u0411\u0435\u0437 \u043F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438",
  "Chart": "\u0413\u0440\u0430\u0444\u0438\u043A",
  "Chart by category": "\u0413\u0440\u0430\u0444\u0438\u043A \u043F\u043E \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F\u043C",
  "Chart of expenses and income totals": "\u0413\u0440\u0430\u0444\u0438\u043A \u0438\u0442\u043E\u0433\u043E\u0432 \u0440\u0430\u0441\u0445\u043E\u0434\u043E\u0432 \u0438 \u0434\u043E\u0445\u043E\u0434\u043E\u0432",
  "Check for updates": "\u041F\u0440\u043E\u0432\u0435\u0440\u0438\u0442\u044C \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u044F",
  "Checking\u2026": "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430\u2026",
  "Current balance": "\u0422\u0435\u043A\u0443\u0449\u0438\u0439 \u0431\u0430\u043B\u0430\u043D\u0441",
  "Date": "\u0414\u0430\u0442\u0430",
  "Description": "\u041E\u043F\u0438\u0441\u0430\u043D\u0438\u0435",
  "Details": "\u041F\u043E\u0434\u0440\u043E\u0431\u043D\u0435\u0435",
  "Details of {name}": "\u041F\u043E\u0434\u0440\u043E\u0431\u043D\u043E\u0441\u0442\u0438: {name}",
  "Details {name}": "\u041F\u043E\u0434\u0440\u043E\u0431\u043D\u043E\u0441\u0442\u0438: {name}",
  "Delete {name}": "\u0423\u0434\u0430\u043B\u0438\u0442\u044C: {name}",
  "Rename": "\u041F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u043E\u0432\u0430\u0442\u044C",
  "Rename {name}": "\u041F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u043E\u0432\u0430\u0442\u044C: {name}",
  "Earnings - Income (Net)": "\u0417\u0430\u0440\u0430\u0431\u043E\u0442\u043E\u043A - \u0414\u043E\u0445\u043E\u0434 (\u0447\u0438\u0441\u0442\u044B\u0439)",
  "Spending - Recurring Payments": "\u0422\u0440\u0430\u0442\u044B - \u0420\u0435\u0433\u0443\u043B\u044F\u0440\u043D\u044B\u0435 \u043F\u043B\u0430\u0442\u0435\u0436\u0438",
  "End": "\u041A\u043E\u043D\u0435\u0446",
  "Start": "\u041D\u0430\u0447\u0430\u043B\u043E",
  "End Date": "\u0414\u0430\u0442\u0430 \u043E\u043A\u043E\u043D\u0447\u0430\u043D\u0438\u044F",
  "End date": "\u0414\u0430\u0442\u0430 \u043E\u043A\u043E\u043D\u0447\u0430\u043D\u0438\u044F",
  "Start Date": "\u0414\u0430\u0442\u0430 \u043D\u0430\u0447\u0430\u043B\u0430",
  "Start date": "\u0414\u0430\u0442\u0430 \u043D\u0430\u0447\u0430\u043B\u0430",
  "Estimated monthly total": "\u041E\u0440\u0438\u0435\u043D\u0442\u0438\u0440\u043E\u0432\u043E\u0447\u043D\u044B\u0439 \u0438\u0442\u043E\u0433 \u0437\u0430 \u043C\u0435\u0441\u044F\u0446",
  "Expenses": "\u0420\u0430\u0441\u0445\u043E\u0434\u044B",
  "Income": "\u0414\u043E\u0445\u043E\u0434\u044B",
  "Fact + Plan": "\u0424\u0430\u043A\u0442 + \u041F\u043B\u0430\u043D",
  "fact": "\u0444\u0430\u043A\u0442",
  "plan": "\u043F\u043B\u0430\u043D",
  "past": "\u043F\u0440\u043E\u0448\u043B\u043E\u0435",
  "Forecast": "\u041F\u0440\u043E\u0433\u043D\u043E\u0437",
  "Forecasted {name}": "\u041F\u0440\u043E\u0433\u043D\u043E\u0437: {name}",
  "File": "\u0424\u0430\u0439\u043B",
  "From": "\u0421",
  "To": "\u041F\u043E",
  "From date": "\u0414\u0430\u0442\u0430 \u043D\u0430\u0447\u0430\u043B\u0430 \u043F\u0435\u0440\u0438\u043E\u0434\u0430",
  "To date": "\u0414\u0430\u0442\u0430 \u043A\u043E\u043D\u0446\u0430 \u043F\u0435\u0440\u0438\u043E\u0434\u0430",
  "From/To": "\u041E\u0442\u043A\u0443\u0434\u0430/\u041A\u0443\u0434\u0430",
  "To bank account": "\u041D\u0430 \u0431\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0439 \u0441\u0447\u0451\u0442",
  "Initial amount": "\u041D\u0430\u0447\u0430\u043B\u044C\u043D\u0430\u044F \u0441\u0443\u043C\u043C\u0430",
  "Initial balance": "\u041D\u0430\u0447\u0430\u043B\u044C\u043D\u044B\u0439 \u0431\u0430\u043B\u0430\u043D\u0441",
  "Interest rate": "\u041F\u0440\u043E\u0446\u0435\u043D\u0442\u043D\u0430\u044F \u0441\u0442\u0430\u0432\u043A\u0430",
  "Lender": "\u041A\u0440\u0435\u0434\u0438\u0442\u043E\u0440",
  "Loans info": "\u0418\u043D\u0444\u043E\u0440\u043C\u0430\u0446\u0438\u044F \u043E \u043A\u0440\u0435\u0434\u0438\u0442\u0430\u0445",
  "Monthly payment": "\u0415\u0436\u0435\u043C\u0435\u0441\u044F\u0447\u043D\u044B\u0439 \u043F\u043B\u0430\u0442\u0451\u0436",
  "Paid off, $": "\u041F\u043E\u0433\u0430\u0448\u0435\u043D\u043E, $",
  "Paid off, %": "\u041F\u043E\u0433\u0430\u0448\u0435\u043D\u043E, %",
  "Type of loan": "\u0412\u0438\u0434 \u043A\u0440\u0435\u0434\u0438\u0442\u0430",
  "calculated": "\u0440\u0430\u0441\u0441\u0447\u0438\u0442\u0430\u043D\u043E",
  "Name": "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435",
  "Type": "\u0422\u0438\u043F",
  "Used by": "\u0418\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0435\u0442\u0441\u044F",
  "Net": "\u0418\u0442\u043E\u0433\u043E",
  "New account type": "\u041D\u043E\u0432\u044B\u0439 \u0442\u0438\u043F \u0441\u0447\u0451\u0442\u0430",
  "New account type name": "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043D\u043E\u0432\u043E\u0433\u043E \u0442\u0438\u043F\u0430 \u0441\u0447\u0451\u0442\u0430",
  "New bank account name": "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043D\u043E\u0432\u043E\u0433\u043E \u0431\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u043E\u0433\u043E \u0441\u0447\u0451\u0442\u0430",
  "New category": "\u041D\u043E\u0432\u0430\u044F \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F",
  "New category name": "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043D\u043E\u0432\u043E\u0439 \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438",
  "New subcategory": "\u041D\u043E\u0432\u0430\u044F \u043F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F",
  "New subcategory name": "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043D\u043E\u0432\u043E\u0439 \u043F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438",
  "Next payment date": "\u0414\u0430\u0442\u0430 \u0441\u043B\u0435\u0434\u0443\u044E\u0449\u0435\u0433\u043E \u043F\u043B\u0430\u0442\u0435\u0436\u0430",
  "No type": "\u0411\u0435\u0437 \u0442\u0438\u043F\u0430",
  "No types yet": "\u0422\u0438\u043F\u043E\u0432 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442",
  "None flagged": "\u041F\u043E\u0434\u043E\u0437\u0440\u0438\u0442\u0435\u043B\u044C\u043D\u044B\u0445 \u043D\u0435\u0442",
  "Number of periods for forecast": "\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u043F\u0435\u0440\u0438\u043E\u0434\u043E\u0432 \u043F\u0440\u043E\u0433\u043D\u043E\u0437\u0430",
  "Number of periods for past back": "\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u043F\u0435\u0440\u0438\u043E\u0434\u043E\u0432 \u0432 \u043F\u0440\u043E\u0448\u043B\u043E\u0435",
  "Number of periods for the past": "\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u043F\u0435\u0440\u0438\u043E\u0434\u043E\u0432 \u043F\u0440\u043E\u0448\u043B\u043E\u0433\u043E",
  "Payee": "\u041F\u043E\u043B\u0443\u0447\u0430\u0442\u0435\u043B\u044C",
  "Payee (optional)": "\u041F\u043E\u043B\u0443\u0447\u0430\u0442\u0435\u043B\u044C (\u043D\u0435\u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u043E)",
  "Per month": "\u0412 \u043C\u0435\u0441\u044F\u0446",
  "Periods back": "\u041F\u0435\u0440\u0438\u043E\u0434\u043E\u0432 \u043D\u0430\u0437\u0430\u0434",
  "Periods back (fact)": "\u041F\u0435\u0440\u0438\u043E\u0434\u043E\u0432 \u043D\u0430\u0437\u0430\u0434 (\u0444\u0430\u043A\u0442)",
  "Periods forward": "\u041F\u0435\u0440\u0438\u043E\u0434\u043E\u0432 \u0432\u043F\u0435\u0440\u0451\u0434",
  "Periods forward (plan)": "\u041F\u0435\u0440\u0438\u043E\u0434\u043E\u0432 \u0432\u043F\u0435\u0440\u0451\u0434 (\u043F\u043B\u0430\u043D)",
  "Pie amounts": "\u0421\u0443\u043C\u043C\u044B \u043D\u0430 \u0434\u0438\u0430\u0433\u0440\u0430\u043C\u043C\u0435",
  "Pink": "\u0420\u043E\u0437\u043E\u0432\u044B\u0439",
  "Green": "\u0417\u0435\u043B\u0451\u043D\u044B\u0439",
  "red": "\u043A\u0440\u0430\u0441\u043D\u044B\u0435",
  "Reading\u2026": "\u0427\u0442\u0435\u043D\u0438\u0435\u2026",
  "Saldo": "\u0421\u0430\u043B\u044C\u0434\u043E",
  "Select bank account": "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0431\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0439 \u0441\u0447\u0451\u0442",
  "Share": "\u0414\u043E\u043B\u044F",
  "Show": "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C",
  "Show by": "\u0413\u0440\u0443\u043F\u043F\u0438\u0440\u043E\u0432\u043A\u0430",
  "Source": "\u0418\u0441\u0442\u043E\u0447\u043D\u0438\u043A",
  "Statement's Day of Month": "\u0414\u0435\u043D\u044C \u0432\u044B\u043F\u0438\u0441\u043A\u0438 (\u0447\u0438\u0441\u043B\u043E \u043C\u0435\u0441\u044F\u0446\u0430)",
  "Suspicious": "\u041F\u043E\u0434\u043E\u0437\u0440\u0438\u0442\u0435\u043B\u044C\u043D\u0430\u044F",
  "Suspicious: {d}": "\u041F\u043E\u0434\u043E\u0437\u0440\u0438\u0442\u0435\u043B\u044C\u043D\u0430\u044F: {d}",
  "Total": "\u0418\u0442\u043E\u0433\u043E",
  "Total per month": "\u0418\u0442\u043E\u0433\u043E \u0432 \u043C\u0435\u0441\u044F\u0446",
  "Upload": "\u0417\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C",
  "User guide": "\u0420\u0443\u043A\u043E\u0432\u043E\u0434\u0441\u0442\u0432\u043E \u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u044F",
  "What for": "\u0417\u0430 \u0447\u0442\u043E",
  "Account flow of {name} from {from} to {to}. Lowest {low} in {lowMonth}, highest {high} in {highMonth}.": "\u0414\u0432\u0438\u0436\u0435\u043D\u0438\u0435 \u043F\u043E \u0441\u0447\u0451\u0442\u0443 {name} \u0441 {from} \u043F\u043E {to}. \u041C\u0438\u043D\u0438\u043C\u0443\u043C {low} ({lowMonth}), \u043C\u0430\u043A\u0441\u0438\u043C\u0443\u043C {high} ({highMonth}).",
  "current {noun}": "\u0442\u0435\u043A\u0443\u0449\u0438\u0439 \u043F\u0435\u0440\u0438\u043E\u0434 ({noun})",
  "current {noun}: fact + plan": "\u0442\u0435\u043A\u0443\u0449\u0438\u0439 \u043F\u0435\u0440\u0438\u043E\u0434 ({noun}): \u0444\u0430\u043A\u0442 + \u043F\u043B\u0430\u043D",
  "current {unit}": "\u0442\u0435\u043A\u0443\u0449\u0438\u0439 \u043F\u0435\u0440\u0438\u043E\u0434 ({unit})",
  "details": "\u043F\u043E\u0434\u0440\u043E\u0431\u043D\u043E\u0441\u0442\u0438",
  "subcategories": "\u043F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438",
  "transactions": "\u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438",
  "last {n} transactions": "\u043F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0435 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438: {n}",
  "Show last {n}": "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u043F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0435: {n}",
  "expenses": "\u0440\u0430\u0441\u0445\u043E\u0434\u044B",
  "income": "\u0434\u043E\u0445\u043E\u0434\u044B",
  "this month": "\u044D\u0442\u043E\u0442 \u043C\u0435\u0441\u044F\u0446",
  "in this month": "\u0432 \u044D\u0442\u043E\u043C \u043C\u0435\u0441\u044F\u0446\u0435",
  "in {period}": "\u0437\u0430 {period}",
  "all time up to now": "\u0432\u0441\u0451 \u0432\u0440\u0435\u043C\u044F \u0434\u043E \u0441\u0435\u0433\u043E\u0434\u043D\u044F",
  "Version {v}": "\u0412\u0435\u0440\u0441\u0438\u044F {v}",
  "Update to {v}": "\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u0434\u043E {v}",
  "What is new:": "\u0427\u0442\u043E \u043D\u043E\u0432\u043E\u0433\u043E:",
  "Smaller categories ({n})": "\u041C\u0435\u043B\u043A\u0438\u0435 \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438 ({n})",
  "Click to open": "\u041D\u0430\u0436\u043C\u0438\u0442\u0435, \u0447\u0442\u043E\u0431\u044B \u043E\u0442\u043A\u0440\u044B\u0442\u044C",
  "Click to open.": "\u041D\u0430\u0436\u043C\u0438\u0442\u0435, \u0447\u0442\u043E\u0431\u044B \u043E\u0442\u043A\u0440\u044B\u0442\u044C.",
  "Click to adjust.": "\u041D\u0430\u0436\u043C\u0438\u0442\u0435, \u0447\u0442\u043E\u0431\u044B \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C.",
  "Click to collapse": "\u041D\u0430\u0436\u043C\u0438\u0442\u0435, \u0447\u0442\u043E\u0431\u044B \u0441\u0432\u0435\u0440\u043D\u0443\u0442\u044C",
  "Click to expand": "\u041D\u0430\u0436\u043C\u0438\u0442\u0435, \u0447\u0442\u043E\u0431\u044B \u0440\u0430\u0437\u0432\u0435\u0440\u043D\u0443\u0442\u044C",
  "Click to edit": "\u041D\u0430\u0436\u043C\u0438\u0442\u0435, \u0447\u0442\u043E\u0431\u044B \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C",
  "Click to edit its subcategories": "\u041D\u0430\u0436\u043C\u0438\u0442\u0435, \u0447\u0442\u043E\u0431\u044B \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u043F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438",
  "Click to rename": "\u041D\u0430\u0436\u043C\u0438\u0442\u0435, \u0447\u0442\u043E\u0431\u044B \u043F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u043E\u0432\u0430\u0442\u044C",
  "Loading\u2026": "\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430\u2026",
  "\u2026and {n} more": "\u2026\u0438 \u0435\u0449\u0451 {n}",
  "Log in again": "\u0412\u043E\u0439\u0442\u0438 \u0441\u043D\u043E\u0432\u0430",
  "Session timed out. Please relogin.": "\u0412\u0440\u0435\u043C\u044F \u0441\u0435\u0430\u043D\u0441\u0430 \u0438\u0441\u0442\u0435\u043A\u043B\u043E. \u0412\u043E\u0439\u0434\u0438\u0442\u0435 \u0441\u043D\u043E\u0432\u0430.",
  "Fact: what is real so far": "\u0424\u0430\u043A\u0442: \u0442\u043E, \u0447\u0442\u043E \u0443\u0436\u0435 \u043F\u0440\u043E\u0438\u0437\u043E\u0448\u043B\u043E",
  "Fact + Plan: what is expected for the month": "\u0424\u0430\u043A\u0442 + \u041F\u043B\u0430\u043D: \u0447\u0442\u043E \u043E\u0436\u0438\u0434\u0430\u0435\u0442\u0441\u044F \u0437\u0430 \u043C\u0435\u0441\u044F\u0446",
  "Show all forecast items": "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0432\u0441\u0435 \u043F\u0443\u043D\u043A\u0442\u044B \u043F\u0440\u043E\u0433\u043D\u043E\u0437\u0430",
  "Show all transactions": "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0432\u0441\u0435 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438",
  "Show forecast details": "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0434\u0435\u0442\u0430\u043B\u0438 \u043F\u0440\u043E\u0433\u043D\u043E\u0437\u0430",
  "Show transactions": "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438",
  "Show and edit the last {n} transactions": "\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0438 \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u043F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0435 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438: {n}",
  "Positive on {date}": "\u041F\u043E\u043B\u043E\u0436\u0438\u0442\u0435\u043B\u044C\u043D\u044B\u0439 \u0441 {date}",
  "Not positive within {horizon}": "\u041D\u0435 \u0441\u0442\u0430\u043D\u0435\u0442 \u043F\u043E\u043B\u043E\u0436\u0438\u0442\u0435\u043B\u044C\u043D\u044B\u043C \u0437\u0430 {horizon}",
  "{n} hidden right now": "\u0441\u043A\u0440\u044B\u0442\u043E \u0441\u0435\u0439\u0447\u0430\u0441: {n}",
  "Initial balance {a} plus real transactions {b}": "\u041D\u0430\u0447\u0430\u043B\u044C\u043D\u044B\u0439 \u0431\u0430\u043B\u0430\u043D\u0441 {a} \u043F\u043B\u044E\u0441 \u0440\u0435\u0430\u043B\u044C\u043D\u044B\u0435 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438 {b}",
  "Fact {a} plus plan {b}": "\u0424\u0430\u043A\u0442 {a} \u043F\u043B\u044E\u0441 \u043F\u043B\u0430\u043D {b}",
  "higher than income's Fact + Plan": "\u0431\u043E\u043B\u044C\u0448\u0435, \u0447\u0435\u043C \xAB\u0424\u0430\u043A\u0442 + \u041F\u043B\u0430\u043D\xBB \u043F\u043E \u0434\u043E\u0445\u043E\u0434\u0430\u043C",
  "Forecast {a} minus fact {b}": "\u041F\u0440\u043E\u0433\u043D\u043E\u0437 {a} \u043C\u0438\u043D\u0443\u0441 \u0444\u0430\u043A\u0442 {b}",
  "Pie chart of {what} by category this month": "\u041A\u0440\u0443\u0433\u043E\u0432\u0430\u044F \u0434\u0438\u0430\u0433\u0440\u0430\u043C\u043C\u0430: {what} \u043F\u043E \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F\u043C \u0437\u0430 \u044D\u0442\u043E\u0442 \u043C\u0435\u0441\u044F\u0446",
  "Pie chart of {what} by category in {month}": "\u041A\u0440\u0443\u0433\u043E\u0432\u0430\u044F \u0434\u0438\u0430\u0433\u0440\u0430\u043C\u043C\u0430: {what} \u043F\u043E \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F\u043C, {month}",
  "No {what} yet.": "\u041F\u043E\u043A\u0430 \u043D\u0435\u0442 \u0434\u0430\u043D\u043D\u044B\u0445: {what}.",
  "Expenses and income totals \xB7 by {unit}": "\u0418\u0442\u043E\u0433\u0438 \u0440\u0430\u0441\u0445\u043E\u0434\u043E\u0432 \u0438 \u0434\u043E\u0445\u043E\u0434\u043E\u0432 \xB7 \u043F\u043E \u043F\u0435\u0440\u0438\u043E\u0434\u0430\u043C ({unit})",
  "1 to {max}, default {def}": "\u041E\u0442 1 \u0434\u043E {max}, \u043F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E {def}"
};

// src/client/ru/loans.ts
var loans = {
  "Interest rate, %": "\u041F\u0440\u043E\u0446\u0435\u043D\u0442\u043D\u0430\u044F \u0441\u0442\u0430\u0432\u043A\u0430, %",
  "Rate, %": "\u0421\u0442\u0430\u0432\u043A\u0430, %",
  "Description (optional)": "\u041E\u043F\u0438\u0441\u0430\u043D\u0438\u0435 (\u043D\u0435\u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u043E)",
  "New loan type": "\u0412\u0438\u0434 \u043D\u043E\u0432\u043E\u0433\u043E \u043A\u0440\u0435\u0434\u0438\u0442\u0430",
  "New loan lender": "\u041A\u0440\u0435\u0434\u0438\u0442\u043E\u0440 \u043D\u043E\u0432\u043E\u0433\u043E \u043A\u0440\u0435\u0434\u0438\u0442\u0430",
  "New loan description": "\u041E\u043F\u0438\u0441\u0430\u043D\u0438\u0435 \u043D\u043E\u0432\u043E\u0433\u043E \u043A\u0440\u0435\u0434\u0438\u0442\u0430",
  "New loan interest rate": "\u041F\u0440\u043E\u0446\u0435\u043D\u0442\u043D\u0430\u044F \u0441\u0442\u0430\u0432\u043A\u0430 \u043D\u043E\u0432\u043E\u0433\u043E \u043A\u0440\u0435\u0434\u0438\u0442\u0430",
  "New loan initial amount": "\u041D\u0430\u0447\u0430\u043B\u044C\u043D\u0430\u044F \u0441\u0443\u043C\u043C\u0430 \u043D\u043E\u0432\u043E\u0433\u043E \u043A\u0440\u0435\u0434\u0438\u0442\u0430",
  "New loan current balance": "\u0422\u0435\u043A\u0443\u0449\u0438\u0439 \u0431\u0430\u043B\u0430\u043D\u0441 \u043D\u043E\u0432\u043E\u0433\u043E \u043A\u0440\u0435\u0434\u0438\u0442\u0430",
  "New loan monthly payment": "\u0415\u0436\u0435\u043C\u0435\u0441\u044F\u0447\u043D\u044B\u0439 \u043F\u043B\u0430\u0442\u0451\u0436 \u043D\u043E\u0432\u043E\u0433\u043E \u043A\u0440\u0435\u0434\u0438\u0442\u0430",
  "New loan start date": "\u0414\u0430\u0442\u0430 \u043D\u0430\u0447\u0430\u043B\u0430 \u043D\u043E\u0432\u043E\u0433\u043E \u043A\u0440\u0435\u0434\u0438\u0442\u0430",
  "New loan end date": "\u0414\u0430\u0442\u0430 \u043E\u043A\u043E\u043D\u0447\u0430\u043D\u0438\u044F \u043D\u043E\u0432\u043E\u0433\u043E \u043A\u0440\u0435\u0434\u0438\u0442\u0430"
};

// src/client/ru/messages.ts
var messages = {
  "Could not add account.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0434\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0441\u0447\u0451\u0442.",
  "Could not add category.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0434\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044E.",
  "Could not add the account type.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0434\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0442\u0438\u043F \u0441\u0447\u0451\u0442\u0430.",
  "Could not add the income. Check the fields and try again.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0434\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0434\u043E\u0445\u043E\u0434. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043F\u043E\u043B\u044F \u0438 \u043F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u0435.",
  "Could not add the payment. Check the fields and try again.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0434\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u043F\u043B\u0430\u0442\u0451\u0436. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043F\u043E\u043B\u044F \u0438 \u043F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u0435.",
  "Could not add the subcategory.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0434\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u043F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044E.",
  "Could not delete the account type.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u0442\u0438\u043F \u0441\u0447\u0451\u0442\u0430.",
  "Could not delete the income.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u0434\u043E\u0445\u043E\u0434.",
  "Could not delete the payment.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u043F\u043B\u0430\u0442\u0451\u0436.",
  "Could not delete the subcategory.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u043F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044E.",
  "Could not load the annual summary.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C \u0433\u043E\u0434\u043E\u0432\u0443\u044E \u0441\u0432\u043E\u0434\u043A\u0443.",
  "Could not load the transactions.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438.",
  "Could not rename the account type.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u043E\u0432\u0430\u0442\u044C \u0442\u0438\u043F \u0441\u0447\u0451\u0442\u0430.",
  "Could not rename the subcategory.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u043E\u0432\u0430\u0442\u044C \u043F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044E.",
  "Could not save the forecast.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u043F\u0440\u043E\u0433\u043D\u043E\u0437.",
  "Could not save the transaction.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u044E.",
  "Could not save. Check the fields and try again.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043F\u043E\u043B\u044F \u0438 \u043F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u0435.",
  "Choose a bank account.": "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0431\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0439 \u0441\u0447\u0451\u0442.",
  "Choose a date.": "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0434\u0430\u0442\u0443.",
  "Choose the account the money goes to.": "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0441\u0447\u0451\u0442, \u043D\u0430 \u043A\u043E\u0442\u043E\u0440\u044B\u0439 \u043F\u043E\u0441\u0442\u0443\u043F\u0430\u044E\u0442 \u0434\u0435\u043D\u044C\u0433\u0438.",
  "Choose the start date.": "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0434\u0430\u0442\u0443 \u043D\u0430\u0447\u0430\u043B\u0430.",
  "Choose two different accounts.": "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0434\u0432\u0430 \u0440\u0430\u0437\u043D\u044B\u0445 \u0441\u0447\u0451\u0442\u0430.",
  "Choose where the payment comes from.": "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435, \u043E\u0442\u043A\u0443\u0434\u0430 \u0438\u0434\u0451\u0442 \u043F\u043B\u0430\u0442\u0451\u0436.",
  'Delete "{d}" ({amount}) on {date}?': "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \xAB{d}\xBB ({amount}) \u043E\u0442 {date}?",
  'Delete the account type "{name}"?': "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0442\u0438\u043F \u0441\u0447\u0451\u0442\u0430 \xAB{name}\xBB?",
  'Delete the income from "{from}" for {who} ({amount})?': "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0434\u043E\u0445\u043E\u0434 \u043E\u0442 \xAB{from}\xBB \u0434\u043B\u044F {who} ({amount})?",
  'Delete the monthly payment to "{to}" ({amount})?': "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0435\u0436\u0435\u043C\u0435\u0441\u044F\u0447\u043D\u044B\u0439 \u043F\u043B\u0430\u0442\u0451\u0436 \u043F\u043E\u043B\u0443\u0447\u0430\u0442\u0435\u043B\u044E \xAB{to}\xBB ({amount})?",
  'Delete the subcategory "{name}"?': "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u043F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044E \xAB{name}\xBB?",
  "Delete the {type} from {lender}?": "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u043A\u0440\u0435\u0434\u0438\u0442 \xAB{type}\xBB \u043E\u0442 {lender}?",
  "Emailed {n} suspicious transactions.": "\u041E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u043E \u043F\u0438\u0441\u044C\u043C\u043E \u043E \u043F\u043E\u0434\u043E\u0437\u0440\u0438\u0442\u0435\u043B\u044C\u043D\u044B\u0445 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u044F\u0445: {n}.",
  "Enter a category name.": "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438.",
  "Enter a subcategory name.": "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438.",
  "Enter a valid amount.": "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u0443\u044E \u0441\u0443\u043C\u043C\u0443.",
  "Enter a valid initial balance.": "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u043D\u0430\u0447\u0430\u043B\u044C\u043D\u044B\u0439 \u0431\u0430\u043B\u0430\u043D\u0441.",
  "Enter an account name.": "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0441\u0447\u0451\u0442\u0430.",
  "Enter an account type name.": "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0442\u0438\u043F\u0430 \u0441\u0447\u0451\u0442\u0430.",
  "Enter an amount.": "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u0441\u0443\u043C\u043C\u0443.",
  "Enter an initial amount above zero.": "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043D\u0430\u0447\u0430\u043B\u044C\u043D\u0443\u044E \u0441\u0443\u043C\u043C\u0443 \u0431\u043E\u043B\u044C\u0448\u0435 \u043D\u0443\u043B\u044F.",
  "Enter an interest rate from 0 to 100.": "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043F\u0440\u043E\u0446\u0435\u043D\u0442\u043D\u0443\u044E \u0441\u0442\u0430\u0432\u043A\u0443 \u043E\u0442 0 \u0434\u043E 100.",
  "Enter the current balance (zero or more).": "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u0442\u0435\u043A\u0443\u0449\u0438\u0439 \u0431\u0430\u043B\u0430\u043D\u0441 (\u043D\u043E\u043B\u044C \u0438\u043B\u0438 \u0431\u043E\u043B\u044C\u0448\u0435).",
  "Enter the lender.": "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043A\u0440\u0435\u0434\u0438\u0442\u043E\u0440\u0430.",
  "Enter the monthly payment (zero or more), or leave it empty.": "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u0435\u0436\u0435\u043C\u0435\u0441\u044F\u0447\u043D\u044B\u0439 \u043F\u043B\u0430\u0442\u0451\u0436 (\u043D\u043E\u043B\u044C \u0438\u043B\u0438 \u0431\u043E\u043B\u044C\u0448\u0435) \u0438\u043B\u0438 \u043E\u0441\u0442\u0430\u0432\u044C\u0442\u0435 \u043F\u043E\u043B\u0435 \u043F\u0443\u0441\u0442\u044B\u043C.",
  "Enter the type of loan.": "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u0432\u0438\u0434 \u043A\u0440\u0435\u0434\u0438\u0442\u0430.",
  "The description is longer than 500 characters.": "\u041E\u043F\u0438\u0441\u0430\u043D\u0438\u0435 \u0434\u043B\u0438\u043D\u043D\u0435\u0435 500 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432.",
  "The end date is before the start date.": "\u0414\u0430\u0442\u0430 \u043E\u043A\u043E\u043D\u0447\u0430\u043D\u0438\u044F \u0440\u0430\u043D\u044C\u0448\u0435 \u0434\u0430\u0442\u044B \u043D\u0430\u0447\u0430\u043B\u0430.",
  "The start date is after the end date.": "\u0414\u0430\u0442\u0430 \u043D\u0430\u0447\u0430\u043B\u0430 \u043F\u043E\u0437\u0436\u0435 \u0434\u0430\u0442\u044B \u043E\u043A\u043E\u043D\u0447\u0430\u043D\u0438\u044F.",
  "Failed to add the transfer": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0434\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u043F\u0435\u0440\u0435\u0432\u043E\u0434",
  "Failed to add transaction": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0434\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u044E",
  "Failed to delete transaction": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u044E",
  "Failed to load data": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C \u0434\u0430\u043D\u043D\u044B\u0435",
  "Failed to load income": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C \u0434\u043E\u0445\u043E\u0434\u044B",
  "Failed to load monthly payments": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C \u0435\u0436\u0435\u043C\u0435\u0441\u044F\u0447\u043D\u044B\u0435 \u043F\u043B\u0430\u0442\u0435\u0436\u0438",
  "Failed to load the account types.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C \u0442\u0438\u043F\u044B \u0441\u0447\u0435\u0442\u043E\u0432.",
  "Failed to load the amounts.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C \u0441\u0443\u043C\u043C\u044B.",
  "Failed to load the loans.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C \u043A\u0440\u0435\u0434\u0438\u0442\u044B.",
  "Failed to load the subcategories.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C \u043F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438.",
  "Failed to load transactions": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438",
  "Import failed. Check your connection and try again.": "\u0418\u043C\u043F\u043E\u0440\u0442 \u043D\u0435 \u0443\u0434\u0430\u043B\u0441\u044F. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0441\u043E\u0435\u0434\u0438\u043D\u0435\u043D\u0438\u0435 \u0438 \u043F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u0435.",
  "Import failed.": "\u0418\u043C\u043F\u043E\u0440\u0442 \u043D\u0435 \u0443\u0434\u0430\u043B\u0441\u044F.",
  "Imported {n} transactions.": "\u0418\u043C\u043F\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u043E \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0439: {n}.",
  "Skipped {n} already imported.": "\u041F\u0440\u043E\u043F\u0443\u0449\u0435\u043D\u043E \u0443\u0436\u0435 \u0438\u043C\u043F\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u044B\u0445: {n}.",
  "{n} suspicious transactions were saved and flagged, but the email was not sent ({note}).": "\u041F\u043E\u0434\u043E\u0437\u0440\u0438\u0442\u0435\u043B\u044C\u043D\u044B\u0435 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438 ({n}) \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u044B \u0438 \u043F\u043E\u043C\u0435\u0447\u0435\u043D\u044B, \u043D\u043E \u043F\u0438\u0441\u044C\u043C\u043E \u043D\u0435 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u043E ({note}).",
  "In use by {n} bank account(s), so it cannot be deleted": "\u0418\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0435\u0442\u0441\u044F \u0441\u0447\u0435\u0442\u0430\u043C\u0438: {n}, \u043F\u043E\u044D\u0442\u043E\u043C\u0443 \u0435\u0433\u043E \u043D\u0435\u043B\u044C\u0437\u044F \u0443\u0434\u0430\u043B\u0438\u0442\u044C",
  "In use by {n} item(s), so it cannot be deleted": "\u0418\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0435\u0442\u0441\u044F \u0437\u0430\u043F\u0438\u0441\u044F\u043C\u0438: {n}, \u043F\u043E\u044D\u0442\u043E\u043C\u0443 \u0435\u0433\u043E \u043D\u0435\u043B\u044C\u0437\u044F \u0443\u0434\u0430\u043B\u0438\u0442\u044C",
  "Its {n} subcategory(ies) will be deleted.": "\u0415\u0433\u043E \u043F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438 ({n}) \u0431\u0443\u0434\u0443\u0442 \u0443\u0434\u0430\u043B\u0435\u043D\u044B.",
  "Nothing uses it.": "\u041D\u0438\u0447\u0435\u0433\u043E \u0435\u0433\u043E \u043D\u0435 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0435\u0442.",
  "{n} transaction, payment or income item(s) use it and will become Uncategorized.": "\u0417\u0430\u043F\u0438\u0441\u0438, \u043A\u043E\u0442\u043E\u0440\u044B\u0435 \u0435\u0433\u043E \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u044E\u0442 (\u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438, \u043F\u043B\u0430\u0442\u0435\u0436\u0438, \u0434\u043E\u0445\u043E\u0434\u044B): {n}. \u041E\u043D\u0438 \u0441\u0442\u0430\u043D\u0443\u0442 \xAB\u0411\u0435\u0437 \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438\xBB.",
  "Bank accounts still use that type, so it cannot be deleted. Change their type first.": "\u042D\u0442\u043E\u0442 \u0442\u0438\u043F \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u044E\u0442 \u0431\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0435 \u0441\u0447\u0435\u0442\u0430, \u043F\u043E\u044D\u0442\u043E\u043C\u0443 \u0435\u0433\u043E \u043D\u0435\u043B\u044C\u0437\u044F \u0443\u0434\u0430\u043B\u0438\u0442\u044C. \u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u0435 \u0438\u0445 \u0442\u0438\u043F.",
  "That account already exists.": "\u0422\u0430\u043A\u043E\u0439 \u0441\u0447\u0451\u0442 \u0443\u0436\u0435 \u0435\u0441\u0442\u044C.",
  "That account type already exists.": "\u0422\u0430\u043A\u043E\u0439 \u0442\u0438\u043F \u0441\u0447\u0451\u0442\u0430 \u0443\u0436\u0435 \u0435\u0441\u0442\u044C.",
  "That category already exists.": "\u0422\u0430\u043A\u0430\u044F \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F \u0443\u0436\u0435 \u0435\u0441\u0442\u044C.",
  "That subcategory already exists.": "\u0422\u0430\u043A\u0430\u044F \u043F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F \u0443\u0436\u0435 \u0435\u0441\u0442\u044C.",
  "That is below zero: fact is already greater than that.": "\u042D\u0442\u043E \u043C\u0435\u043D\u044C\u0448\u0435 \u043D\u0443\u043B\u044F: \u0444\u0430\u043A\u0442 \u0443\u0436\u0435 \u0431\u043E\u043B\u044C\u0448\u0435 \u044D\u0442\u043E\u0439 \u0441\u0443\u043C\u043C\u044B.",
  "Unknown category.": "\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u0430\u044F \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F.",
  "Statement's Day of Month must be a whole number from 1 to 31, or empty.": "\u0414\u0435\u043D\u044C \u0432\u044B\u043F\u0438\u0441\u043A\u0438 \u0434\u043E\u043B\u0436\u0435\u043D \u0431\u044B\u0442\u044C \u0446\u0435\u043B\u044B\u043C \u0447\u0438\u0441\u043B\u043E\u043C \u043E\u0442 1 \u0434\u043E 31 \u0438\u043B\u0438 \u043F\u0443\u0441\u0442\u044B\u043C.",
  "Saved. It is no longer listed here (another account or outside the chosen period).": "\u0421\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u043E. \u0417\u0430\u043F\u0438\u0441\u044C \u0431\u043E\u043B\u044C\u0448\u0435 \u043D\u0435 \u043F\u043E\u043A\u0430\u0437\u0430\u043D\u0430 \u0437\u0434\u0435\u0441\u044C (\u0434\u0440\u0443\u0433\u043E\u0439 \u0441\u0447\u0451\u0442 \u0438\u043B\u0438 \u0432\u043D\u0435 \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u043E\u0433\u043E \u043F\u0435\u0440\u0438\u043E\u0434\u0430).",
  "Saved. It is no longer listed here (another account, dated after today, or not among the newest).": "\u0421\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u043E. \u0417\u0430\u043F\u0438\u0441\u044C \u0431\u043E\u043B\u044C\u0448\u0435 \u043D\u0435 \u043F\u043E\u043A\u0430\u0437\u0430\u043D\u0430 \u0437\u0434\u0435\u0441\u044C (\u0434\u0440\u0443\u0433\u043E\u0439 \u0441\u0447\u0451\u0442, \u0434\u0430\u0442\u0430 \u043F\u043E\u0441\u043B\u0435 \u0441\u0435\u0433\u043E\u0434\u043D\u044F\u0448\u043D\u0435\u0439 \u0438\u043B\u0438 \u043E\u043D\u0430 \u043D\u0435 \u0441\u0440\u0435\u0434\u0438 \u0441\u0430\u043C\u044B\u0445 \u043D\u043E\u0432\u044B\u0445).",
  "You adjusted it (calculated forecast {a}). Click to change, empty to reset.": "\u0412\u044B \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0438 \u0435\u0433\u043E (\u0440\u0430\u0441\u0447\u0451\u0442\u043D\u044B\u0439 \u043F\u0440\u043E\u0433\u043D\u043E\u0437 {a}). \u041D\u0430\u0436\u043C\u0438\u0442\u0435, \u0447\u0442\u043E\u0431\u044B \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C, \u043F\u0443\u0441\u0442\u043E\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435 \u0441\u0431\u0440\u0430\u0441\u044B\u0432\u0430\u0435\u0442.",
  "{n} flagged: will be emailed for investigation": "\u041F\u043E\u043C\u0435\u0447\u0435\u043D\u043E: {n}, \u043F\u0438\u0441\u044C\u043C\u043E \u0431\u0443\u0434\u0435\u0442 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u043E \u0434\u043B\u044F \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0438",
  "{n} rows could not be read and were left out": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C \u0441\u0442\u0440\u043E\u043A\u0438: {n}, \u043E\u043D\u0438 \u043F\u0440\u043E\u043F\u0443\u0449\u0435\u043D\u044B",
  "{n} transactions in total. Import at most {max} at a time.": "\u0412\u0441\u0435\u0433\u043E \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0439: {n}. \u0417\u0430 \u0440\u0430\u0437 \u043C\u043E\u0436\u043D\u043E \u0438\u043C\u043F\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u043D\u0435 \u0431\u043E\u043B\u044C\u0448\u0435 {max}.",
  "Review {n} transactions": "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0439: {n}",
  "Import {n} transactions": "\u0418\u043C\u043F\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0439: {n}",
  "Apply a category or subcategory to all rows with the same payee": "\u041F\u0440\u0438\u043C\u0435\u043D\u044F\u0442\u044C \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044E \u0438\u043B\u0438 \u043F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044E \u043A\u043E \u0432\u0441\u0435\u043C \u0441\u0442\u0440\u043E\u043A\u0430\u043C \u0441 \u0442\u0435\u043C \u0436\u0435 \u043F\u043E\u043B\u0443\u0447\u0430\u0442\u0435\u043B\u0435\u043C",
  "No transactions found.": "\u0422\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u044B.",
  "No transactions.": "\u041D\u0435\u0442 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0439.",
  "choose a bank account.": "\u0432\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0431\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0439 \u0441\u0447\u0451\u0442.",
  "the file is empty.": "\u0444\u0430\u0439\u043B \u043F\u0443\u0441\u0442.",
  "file is too large (limit 1 MB).": "\u0444\u0430\u0439\u043B \u0441\u043B\u0438\u0448\u043A\u043E\u043C \u0431\u043E\u043B\u044C\u0448\u043E\u0439 (\u043F\u0440\u0435\u0434\u0435\u043B 1 \u041C\u0411).",
  "The file is empty.": "\u0424\u0430\u0439\u043B \u043F\u0443\u0441\u0442.",
  "Too many rows. Import at most 500 transactions at a time.": "\u0421\u043B\u0438\u0448\u043A\u043E\u043C \u043C\u043D\u043E\u0433\u043E \u0441\u0442\u0440\u043E\u043A. \u0417\u0430 \u0440\u0430\u0437 \u043C\u043E\u0436\u043D\u043E \u0438\u043C\u043F\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u043D\u0435 \u0431\u043E\u043B\u044C\u0448\u0435 500 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0439.",
  "Missing columns. Expected a date (Posted Date, Posting Date or Date), a description (Payee, Description or Name), and either Amount or Debit/Credit.": "\u041D\u0435 \u0445\u0432\u0430\u0442\u0430\u0435\u0442 \u0441\u0442\u043E\u043B\u0431\u0446\u043E\u0432. \u041D\u0443\u0436\u043D\u044B \u0434\u0430\u0442\u0430 (Posted Date, Posting Date \u0438\u043B\u0438 Date), \u043E\u043F\u0438\u0441\u0430\u043D\u0438\u0435 (Payee, Description \u0438\u043B\u0438 Name) \u0438 \u043B\u0438\u0431\u043E Amount, \u043B\u0438\u0431\u043E Debit/Credit.",
  "Line {line}: duplicate reference number in file, row skipped.": "\u0421\u0442\u0440\u043E\u043A\u0430 {line}: \u043F\u043E\u0432\u0442\u043E\u0440\u044F\u044E\u0449\u0438\u0439\u0441\u044F \u043D\u043E\u043C\u0435\u0440 \u043E\u043F\u0435\u0440\u0430\u0446\u0438\u0438 \u0432 \u0444\u0430\u0439\u043B\u0435, \u0441\u0442\u0440\u043E\u043A\u0430 \u043F\u0440\u043E\u043F\u0443\u0449\u0435\u043D\u0430.",
  "Line {line}: invalid date or amount, row skipped.": "\u0421\u0442\u0440\u043E\u043A\u0430 {line}: \u043D\u0435\u0432\u0435\u0440\u043D\u0430\u044F \u0434\u0430\u0442\u0430 \u0438\u043B\u0438 \u0441\u0443\u043C\u043C\u0430, \u0441\u0442\u0440\u043E\u043A\u0430 \u043F\u0440\u043E\u043F\u0443\u0449\u0435\u043D\u0430.",
  "Choose one or more bank CSV files and set the bank account for each. Supported columns: Posted Date, Payee or Description, and either Amount or Debit and Credit. Transactions you have already imported are skipped.": "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043E\u0434\u0438\u043D \u0438\u043B\u0438 \u043D\u0435\u0441\u043A\u043E\u043B\u044C\u043A\u043E \u0431\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0445 CSV-\u0444\u0430\u0439\u043B\u043E\u0432 \u0438 \u0443\u043A\u0430\u0436\u0438\u0442\u0435 \u0431\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0439 \u0441\u0447\u0451\u0442 \u0434\u043B\u044F \u043A\u0430\u0436\u0434\u043E\u0433\u043E. \u041F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u0435\u043C\u044B\u0435 \u0441\u0442\u043E\u043B\u0431\u0446\u044B: Posted Date, Payee \u0438\u043B\u0438 Description \u0438 \u043B\u0438\u0431\u043E Amount, \u043B\u0438\u0431\u043E Debit \u0438 Credit. \u0423\u0436\u0435 \u0438\u043C\u043F\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u044B\u0435 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438 \u043F\u0440\u043E\u043F\u0443\u0441\u043A\u0430\u044E\u0442\u0441\u044F.",
  "Could not reach the update server. Check your internet connection and try again.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u0432\u044F\u0437\u0430\u0442\u044C\u0441\u044F \u0441 \u0441\u0435\u0440\u0432\u0435\u0440\u043E\u043C \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0439. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0438\u043D\u0442\u0435\u0440\u043D\u0435\u0442 \u0438 \u043F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u0435.",
  "Could not reach the update server. Try again later.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u0432\u044F\u0437\u0430\u0442\u044C\u0441\u044F \u0441 \u0441\u0435\u0440\u0432\u0435\u0440\u043E\u043C \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0439. \u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u0435 \u043F\u043E\u0437\u0436\u0435.",
  "The update information could not be verified, so it was ignored. Please tell the person who set this app up.": "\u0421\u0432\u0435\u0434\u0435\u043D\u0438\u044F \u043E\u0431 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0438 \u043D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0432\u0435\u0440\u0438\u0442\u044C, \u043F\u043E\u044D\u0442\u043E\u043C\u0443 \u043E\u043D\u0438 \u043F\u0440\u043E\u0438\u0433\u043D\u043E\u0440\u0438\u0440\u043E\u0432\u0430\u043D\u044B. \u0421\u043E\u043E\u0431\u0449\u0438\u0442\u0435 \u0447\u0435\u043B\u043E\u0432\u0435\u043A\u0443, \u043A\u043E\u0442\u043E\u0440\u044B\u0439 \u043D\u0430\u0441\u0442\u0440\u043E\u0438\u043B \u044D\u0442\u043E \u043F\u0440\u0438\u043B\u043E\u0436\u0435\u043D\u0438\u0435.",
  "The update information is not in the expected format.": "\u0421\u0432\u0435\u0434\u0435\u043D\u0438\u044F \u043E\u0431 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0438 \u0438\u043C\u0435\u044E\u0442 \u043D\u0435\u043E\u0436\u0438\u0434\u0430\u043D\u043D\u044B\u0439 \u0444\u043E\u0440\u043C\u0430\u0442.",
  "Installing\u2026 please keep this page open.": "\u0423\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0430\u2026 \u043D\u0435 \u0437\u0430\u043A\u0440\u044B\u0432\u0430\u0439\u0442\u0435 \u044D\u0442\u0443 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0443.",
  "Lost the connection during the update. Reload the page and check the version shown at the bottom.": "\u0421\u043E\u0435\u0434\u0438\u043D\u0435\u043D\u0438\u0435 \u043F\u043E\u0442\u0435\u0440\u044F\u043D\u043E \u0432\u043E \u0432\u0440\u0435\u043C\u044F \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u044F. \u041F\u0435\u0440\u0435\u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u0435 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0443 \u0438 \u043F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0432\u0435\u0440\u0441\u0438\u044E \u0432\u043D\u0438\u0437\u0443.",
  "Only the person who set this app up can install the update from here.": "\u0423\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435 \u043E\u0442\u0441\u044E\u0434\u0430 \u043C\u043E\u0436\u0435\u0442 \u0442\u043E\u043B\u044C\u043A\u043E \u0442\u043E\u0442, \u043A\u0442\u043E \u043D\u0430\u0441\u0442\u0440\u043E\u0438\u043B \u044D\u0442\u043E \u043F\u0440\u0438\u043B\u043E\u0436\u0435\u043D\u0438\u0435.",
  "To update, ask the person who set this app up for you.": "\u0427\u0442\u043E\u0431\u044B \u043E\u0431\u043D\u043E\u0432\u0438\u0442\u044C\u0441\u044F, \u043E\u0431\u0440\u0430\u0442\u0438\u0442\u0435\u0441\u044C \u043A \u0442\u043E\u043C\u0443, \u043A\u0442\u043E \u043D\u0430\u0441\u0442\u0440\u043E\u0438\u043B \u0434\u043B\u044F \u0432\u0430\u0441 \u044D\u0442\u043E \u043F\u0440\u0438\u043B\u043E\u0436\u0435\u043D\u0438\u0435.",
  "Updating takes about a minute. Your data stays as it is; if this version needs changes to the database, they are made first, and the page then reloads by itself.": "\u041E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435 \u0437\u0430\u043D\u0438\u043C\u0430\u0435\u0442 \u043E\u043A\u043E\u043B\u043E \u043C\u0438\u043D\u0443\u0442\u044B. \u0412\u0430\u0448\u0438 \u0434\u0430\u043D\u043D\u044B\u0435 \u043E\u0441\u0442\u0430\u044E\u0442\u0441\u044F \u043A\u0430\u043A \u0435\u0441\u0442\u044C; \u0435\u0441\u043B\u0438 \u044D\u0442\u043E\u0439 \u0432\u0435\u0440\u0441\u0438\u0438 \u043D\u0443\u0436\u043D\u044B \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u044F \u0432 \u0431\u0430\u0437\u0435 \u0434\u0430\u043D\u043D\u044B\u0445, \u043E\u043D\u0438 \u0434\u0435\u043B\u0430\u044E\u0442\u0441\u044F \u043F\u0435\u0440\u0432\u044B\u043C\u0438, \u043F\u043E\u0441\u043B\u0435 \u0447\u0435\u0433\u043E \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0430 \u043F\u0435\u0440\u0435\u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u0441\u044F \u0441\u0430\u043C\u0430.",
  "Version {v} is available": "\u0414\u043E\u0441\u0442\u0443\u043F\u043D\u0430 \u0432\u0435\u0440\u0441\u0438\u044F {v}",
  "Version {v} is installed. Reloading\u2026": "\u0412\u0435\u0440\u0441\u0438\u044F {v} \u0443\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u0430. \u041F\u0435\u0440\u0435\u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0430\u2026",
  "You have the newest version ({v}).": "\u0423 \u0432\u0430\u0441 \u0441\u0430\u043C\u0430\u044F \u043D\u043E\u0432\u0430\u044F \u0432\u0435\u0440\u0441\u0438\u044F ({v}).",
  "You have {v}.": "\u0423 \u0432\u0430\u0441 \u0432\u0435\u0440\u0441\u0438\u044F {v}.",
  "The update failed. Nothing else was changed.": "\u041E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435 \u043D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C. \u0411\u043E\u043B\u044C\u0448\u0435 \u043D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043C\u0435\u043D\u044F\u043B\u043E\u0441\u044C.",
  "The update failed unexpectedly. Nothing else was changed.": "\u041E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435 \u043D\u0435\u043E\u0436\u0438\u0434\u0430\u043D\u043D\u043E \u0437\u0430\u0432\u0435\u0440\u0448\u0438\u043B\u043E\u0441\u044C \u043E\u0448\u0438\u0431\u043A\u043E\u0439. \u0411\u043E\u043B\u044C\u0448\u0435 \u043D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043C\u0435\u043D\u044F\u043B\u043E\u0441\u044C.",
  "A transfer needs the Transfer category": "\u0414\u043B\u044F \u043F\u0435\u0440\u0435\u0432\u043E\u0434\u0430 \u043D\u0443\u0436\u043D\u0430 \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F Transfer",
  "Account type already exists": "\u0422\u0430\u043A\u043E\u0439 \u0442\u0438\u043F \u0441\u0447\u0451\u0442\u0430 \u0443\u0436\u0435 \u0435\u0441\u0442\u044C",
  "Account type is in use": "\u0422\u0438\u043F \u0441\u0447\u0451\u0442\u0430 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0435\u0442\u0441\u044F",
  "Bank account already exists": "\u0422\u0430\u043A\u043E\u0439 \u0431\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0439 \u0441\u0447\u0451\u0442 \u0443\u0436\u0435 \u0435\u0441\u0442\u044C",
  "Bank account is in use": "\u0411\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0439 \u0441\u0447\u0451\u0442 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0435\u0442\u0441\u044F",
  "Category already exists": "\u0422\u0430\u043A\u0430\u044F \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F \u0443\u0436\u0435 \u0435\u0441\u0442\u044C",
  "Subcategory already exists": "\u0422\u0430\u043A\u0430\u044F \u043F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F \u0443\u0436\u0435 \u0435\u0441\u0442\u044C",
  "Choose two different accounts": "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0434\u0432\u0430 \u0440\u0430\u0437\u043D\u044B\u0445 \u0441\u0447\u0451\u0442\u0430",
  "Invalid account": "\u041D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 \u0441\u0447\u0451\u0442",
  "Invalid category": "\u041D\u0435\u0432\u0435\u0440\u043D\u0430\u044F \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F",
  "Invalid date": "\u041D\u0435\u0432\u0435\u0440\u043D\u0430\u044F \u0434\u0430\u0442\u0430",
  "Invalid forecast": "\u041D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 \u043F\u0440\u043E\u0433\u043D\u043E\u0437",
  "Invalid income source": "\u041D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 \u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A \u0434\u043E\u0445\u043E\u0434\u0430",
  "Invalid initial balance": "\u041D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 \u043D\u0430\u0447\u0430\u043B\u044C\u043D\u044B\u0439 \u0431\u0430\u043B\u0430\u043D\u0441",
  "Invalid loan": "\u041D\u0435\u0432\u0435\u0440\u043D\u044B\u0435 \u0434\u0430\u043D\u043D\u044B\u0435 \u043A\u0440\u0435\u0434\u0438\u0442\u0430",
  "Invalid monthly payment": "\u041D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 \u0435\u0436\u0435\u043C\u0435\u0441\u044F\u0447\u043D\u044B\u0439 \u043F\u043B\u0430\u0442\u0451\u0436",
  "Invalid name": "\u041D\u0435\u0432\u0435\u0440\u043D\u043E\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435",
  "Invalid statement day (1 to 31)": "\u041D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 \u0434\u0435\u043D\u044C \u0432\u044B\u043F\u0438\u0441\u043A\u0438 (\u043E\u0442 1 \u0434\u043E 31)",
  "Invalid transaction": "\u041D\u0435\u0432\u0435\u0440\u043D\u0430\u044F \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u044F",
  "Invalid transaction in import": "\u041D\u0435\u0432\u0435\u0440\u043D\u0430\u044F \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u044F \u0432 \u0438\u043C\u043F\u043E\u0440\u0442\u0435",
  "Invalid transfer": "\u041D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 \u043F\u0435\u0440\u0435\u0432\u043E\u0434",
  "Not found": "\u041D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E",
  "Nothing to change": "\u041D\u0435\u0447\u0435\u0433\u043E \u043C\u0435\u043D\u044F\u0442\u044C",
  "That name is reserved": "\u042D\u0442\u043E \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0437\u0430\u0440\u0435\u0437\u0435\u0440\u0432\u0438\u0440\u043E\u0432\u0430\u043D\u043E",
  "The end date is before the start date": "\u0414\u0430\u0442\u0430 \u043E\u043A\u043E\u043D\u0447\u0430\u043D\u0438\u044F \u0440\u0430\u043D\u044C\u0448\u0435 \u0434\u0430\u0442\u044B \u043D\u0430\u0447\u0430\u043B\u0430",
  "Unauthorized": "\u041D\u0435\u0442 \u0434\u043E\u0441\u0442\u0443\u043F\u0430",
  "Unknown account": "\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u044B\u0439 \u0441\u0447\u0451\u0442",
  "Unknown account type": "\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u044B\u0439 \u0442\u0438\u043F \u0441\u0447\u0451\u0442\u0430",
  "Unknown category": "\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u0430\u044F \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F",
  "Unknown subcategory": "\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u0430\u044F \u043F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F",
  "Only the person who set this copy up can update it.": "\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u044D\u0442\u0443 \u043A\u043E\u043F\u0438\u044E \u043C\u043E\u0436\u0435\u0442 \u0442\u043E\u043B\u044C\u043A\u043E \u0442\u043E\u0442, \u043A\u0442\u043E \u0435\u0451 \u043D\u0430\u0441\u0442\u0440\u043E\u0438\u043B."
};

// src/client/ru/monthlynet.ts
var monthlynet = {
  "Monthly Net": "\u0427\u0438\u0441\u0442\u044B\u0439 \u0434\u043E\u0445\u043E\u0434 \u0432 \u043C\u0435\u0441\u044F\u0446",
  "Estimated Monthly Income minus Estimated Monthly Expenses. Red when you expect to spend more than you receive.": "\u041E\u0440\u0438\u0435\u043D\u0442\u0438\u0440\u043E\u0432\u043E\u0447\u043D\u044B\u0439 \u0434\u043E\u0445\u043E\u0434 \u0432 \u043C\u0435\u0441\u044F\u0446 \u043C\u0438\u043D\u0443\u0441 \u043E\u0440\u0438\u0435\u043D\u0442\u0438\u0440\u043E\u0432\u043E\u0447\u043D\u044B\u0435 \u0440\u0430\u0441\u0445\u043E\u0434\u044B \u0432 \u043C\u0435\u0441\u044F\u0446. \u041A\u0440\u0430\u0441\u043D\u044B\u0439, \u043A\u043E\u0433\u0434\u0430 \u0432\u044B \u043E\u0436\u0438\u0434\u0430\u0435\u0442\u0435 \u0442\u0440\u0430\u0442\u0438\u0442\u044C \u0431\u043E\u043B\u044C\u0448\u0435, \u0447\u0435\u043C \u043F\u043E\u043B\u0443\u0447\u0430\u0442\u044C."
};

// src/client/ru/signup.ts
var signup = {
  "Sign-ups are full right now": "\u041D\u043E\u0432\u044B\u0435 \u0440\u0435\u0433\u0438\u0441\u0442\u0440\u0430\u0446\u0438\u0438 \u0441\u0435\u0439\u0447\u0430\u0441 \u0437\u0430\u043A\u0440\u044B\u0442\u044B",
  "This app cannot take new people at the moment. Please try again later.": "\u0421\u0435\u0439\u0447\u0430\u0441 \u043F\u0440\u0438\u043B\u043E\u0436\u0435\u043D\u0438\u0435 \u043D\u0435 \u043C\u043E\u0436\u0435\u0442 \u043F\u0440\u0438\u043D\u044F\u0442\u044C \u043D\u043E\u0432\u044B\u0445 \u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u0435\u0439. \u041F\u043E\u043F\u0440\u043E\u0431\u0443\u0439\u0442\u0435 \u043F\u043E\u0437\u0436\u0435.",
  "Back to the front page": "\u041D\u0430 \u0433\u043B\u0430\u0432\u043D\u0443\u044E \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0443"
};

// src/client/ru/tabs.ts
var tabs = {
  "Bank Accounts": "\u0411\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0435 \u0441\u0447\u0435\u0442\u0430"
};

// src/client/ru/texts.ts
var texts = {
  "(a positive amount in any category except Salary and Rewards is a refund and is subtracted here)": "(\u043F\u043E\u043B\u043E\u0436\u0438\u0442\u0435\u043B\u044C\u043D\u0430\u044F \u0441\u0443\u043C\u043C\u0430 \u0432 \u043B\u044E\u0431\u043E\u0439 \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438, \u043A\u0440\u043E\u043C\u0435 Salary \u0438 Rewards, \u0441\u0447\u0438\u0442\u0430\u0435\u0442\u0441\u044F \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u043E\u043C \u0438 \u0432\u044B\u0447\u0438\u0442\u0430\u0435\u0442\u0441\u044F \u0437\u0434\u0435\u0441\u044C)",
  "(shown negative, like the other expense amounts)": "(\u043F\u043E\u043A\u0430\u0437\u0430\u043D \u043E\u0442\u0440\u0438\u0446\u0430\u0442\u0435\u043B\u044C\u043D\u044B\u043C, \u043A\u0430\u043A \u0438 \u043E\u0441\u0442\u0430\u043B\u044C\u043D\u044B\u0435 \u0441\u0443\u043C\u043C\u044B \u0440\u0430\u0441\u0445\u043E\u0434\u043E\u0432)",
  "0 to {max} {noun}. Leave it empty for 25% of the forecast (now {auto}). It is limited by how far back your data goes.": "\u041E\u0442 0 \u0434\u043E {max} ({noun}). \u041E\u0441\u0442\u0430\u0432\u044C\u0442\u0435 \u043F\u043E\u043B\u0435 \u043F\u0443\u0441\u0442\u044B\u043C, \u0447\u0442\u043E\u0431\u044B \u0432\u0437\u044F\u0442\u044C 25% \u043E\u0442 \u043F\u0440\u043E\u0433\u043D\u043E\u0437\u0430 (\u0441\u0435\u0439\u0447\u0430\u0441 {auto}). \u041E\u0433\u0440\u0430\u043D\u0438\u0447\u0435\u043D\u043E \u0442\u0435\u043C, \u043D\u0430\u0441\u043A\u043E\u043B\u044C\u043A\u043E \u0434\u0430\u043B\u0435\u043A\u043E \u0432 \u043F\u0440\u043E\u0448\u043B\u043E\u0435 \u0443\u0445\u043E\u0434\u044F\u0442 \u0432\u0430\u0448\u0438 \u0434\u0430\u043D\u043D\u044B\u0435.",
  "1 to {max} {noun}, default {def}. Each way of showing (months, weeks, days) keeps its own number.": "\u041E\u0442 1 \u0434\u043E {max} ({noun}), \u043F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E {def}. \u0414\u043B\u044F \u043A\u0430\u0436\u0434\u043E\u0433\u043E \u0441\u043F\u043E\u0441\u043E\u0431\u0430 \u043F\u043E\u043A\u0430\u0437\u0430 (\u043C\u0435\u0441\u044F\u0446\u044B, \u043D\u0435\u0434\u0435\u043B\u0438, \u0434\u043D\u0438) \u0447\u0438\u0441\u043B\u043E \u0445\u0440\u0430\u043D\u0438\u0442\u0441\u044F \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u043E.",
  "= a payday this month is today or still to come.": "= \u0432 \u044D\u0442\u043E\u043C \u043C\u0435\u0441\u044F\u0446\u0435 \u0435\u0441\u0442\u044C \u0434\u0435\u043D\u044C \u0432\u044B\u043F\u043B\u0430\u0442\u044B \u0441\u0435\u0433\u043E\u0434\u043D\u044F \u0438\u043B\u0438 \u0432\u043F\u0435\u0440\u0435\u0434\u0438.",
  "= a payment this month is today or still to come.": "= \u0432 \u044D\u0442\u043E\u043C \u043C\u0435\u0441\u044F\u0446\u0435 \u0435\u0441\u0442\u044C \u043F\u043B\u0430\u0442\u0451\u0436 \u0441\u0435\u0433\u043E\u0434\u043D\u044F \u0438\u043B\u0438 \u0432\u043F\u0435\u0440\u0435\u0434\u0438.",
  "= this month's paydays have all passed. No colour = nothing is due this month.": "= \u0432\u0441\u0435 \u0432\u044B\u043F\u043B\u0430\u0442\u044B \u044D\u0442\u043E\u0433\u043E \u043C\u0435\u0441\u044F\u0446\u0430 \u0443\u0436\u0435 \u043F\u0440\u043E\u0448\u043B\u0438. \u0411\u0435\u0437 \u0446\u0432\u0435\u0442\u0430 = \u0432 \u044D\u0442\u043E\u043C \u043C\u0435\u0441\u044F\u0446\u0435 \u043D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043E\u0436\u0438\u0434\u0430\u0435\u0442\u0441\u044F.",
  "= this month's payments have all passed. No colour = nothing is due this month.": "= \u0432\u0441\u0435 \u043F\u043B\u0430\u0442\u0435\u0436\u0438 \u044D\u0442\u043E\u0433\u043E \u043C\u0435\u0441\u044F\u0446\u0430 \u0443\u0436\u0435 \u043F\u0440\u043E\u0448\u043B\u0438. \u0411\u0435\u0437 \u0446\u0432\u0435\u0442\u0430 = \u0432 \u044D\u0442\u043E\u043C \u043C\u0435\u0441\u044F\u0446\u0435 \u043D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043E\u0436\u0438\u0434\u0430\u0435\u0442\u0441\u044F.",
  "A forecast.": "\u042D\u0442\u043E \u043F\u0440\u043E\u0433\u043D\u043E\u0437.",
  "Amounts are monthly averages over {n} {months}.": "\u0421\u0443\u043C\u043C\u044B - \u0441\u0440\u0435\u0434\u043D\u0438\u0435 \u0437\u0430 \u043C\u0435\u0441\u044F\u0446 \u0437\u0430 {n} {months}.",
  "Over {n} {months}": "\u0417\u0430 {n} {months}",
  "Average interest rate, weighted by what is still owed on each loan": "\u0421\u0440\u0435\u0434\u043D\u044F\u044F \u043F\u0440\u043E\u0446\u0435\u043D\u0442\u043D\u0430\u044F \u0441\u0442\u0430\u0432\u043A\u0430, \u0432\u0437\u0432\u0435\u0448\u0435\u043D\u043D\u0430\u044F \u043F\u043E \u043E\u0441\u0442\u0430\u0442\u043A\u0443 \u0434\u043E\u043B\u0433\u0430 \u043F\u043E \u043A\u0430\u0436\u0434\u043E\u043C\u0443 \u043A\u0440\u0435\u0434\u0438\u0442\u0443",
  'Balance starts from the total of the accounts\' balances at the end of last month (the cash at the start of the current month) and adds this month\'s Income and Expenses "Fact + Plan" (so it updates as you add transactions or adjust forecasts). Each blue month then adds its income and subtracts its expenses (forecast plus real transactions dated in it). Earlier months are worked out backwards from the start. Pink means the forecast is below zero. Account flow is the same calculation for the account you choose in its dropdown, or for "Cash accounts", the total of every account that is not Savings (its initial balance, its transactions and the payments and income assigned to it; adjusted forecasts are not applied to it). Your last choice is remembered. Saldo is the total income minus the total expenses of each period (so it is negative when you spend more than you earn): it is what Income and Expenses add up to, not the cash in the bank.': "\u0411\u0430\u043B\u0430\u043D\u0441 \u043D\u0430\u0447\u0438\u043D\u0430\u0435\u0442\u0441\u044F \u0441 \u0441\u0443\u043C\u043C\u044B \u043E\u0441\u0442\u0430\u0442\u043A\u043E\u0432 \u043D\u0430 \u0441\u0447\u0435\u0442\u0430\u0445 \u043D\u0430 \u043A\u043E\u043D\u0435\u0446 \u043F\u0440\u043E\u0448\u043B\u043E\u0433\u043E \u043C\u0435\u0441\u044F\u0446\u0430 (\u043D\u0430\u043B\u0438\u0447\u043D\u044B\u0435 \u043D\u0430 \u043D\u0430\u0447\u0430\u043B\u043E \u0442\u0435\u043A\u0443\u0449\u0435\u0433\u043E \u043C\u0435\u0441\u044F\u0446\u0430) \u0438 \u0434\u043E\u0431\u0430\u0432\u043B\u044F\u0435\u0442 \xAB\u0424\u0430\u043A\u0442 + \u041F\u043B\u0430\u043D\xBB \u044D\u0442\u043E\u0433\u043E \u043C\u0435\u0441\u044F\u0446\u0430 \u043F\u043E \u0434\u043E\u0445\u043E\u0434\u0430\u043C \u0438 \u0440\u0430\u0441\u0445\u043E\u0434\u0430\u043C (\u043F\u043E\u044D\u0442\u043E\u043C\u0443 \u043E\u043D \u043E\u0431\u043D\u043E\u0432\u043B\u044F\u0435\u0442\u0441\u044F, \u043A\u043E\u0433\u0434\u0430 \u0432\u044B \u0434\u043E\u0431\u0430\u0432\u043B\u044F\u0435\u0442\u0435 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438 \u0438\u043B\u0438 \u043C\u0435\u043D\u044F\u0435\u0442\u0435 \u043F\u0440\u043E\u0433\u043D\u043E\u0437\u044B). \u041A\u0430\u0436\u0434\u044B\u0439 \u0441\u0438\u043D\u0438\u0439 \u043C\u0435\u0441\u044F\u0446 \u0437\u0430\u0442\u0435\u043C \u043F\u0440\u0438\u0431\u0430\u0432\u043B\u044F\u0435\u0442 \u0441\u0432\u043E\u0438 \u0434\u043E\u0445\u043E\u0434\u044B \u0438 \u0432\u044B\u0447\u0438\u0442\u0430\u0435\u0442 \u0441\u0432\u043E\u0438 \u0440\u0430\u0441\u0445\u043E\u0434\u044B (\u043F\u0440\u043E\u0433\u043D\u043E\u0437 \u043F\u043B\u044E\u0441 \u0440\u0435\u0430\u043B\u044C\u043D\u044B\u0435 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438 \u0441 \u0434\u0430\u0442\u043E\u0439 \u0432 \u043D\u0451\u043C). \u0411\u043E\u043B\u0435\u0435 \u0440\u0430\u043D\u043D\u0438\u0435 \u043C\u0435\u0441\u044F\u0446\u044B \u0432\u044B\u0447\u0438\u0441\u043B\u044F\u044E\u0442\u0441\u044F \u0432 \u043E\u0431\u0440\u0430\u0442\u043D\u043E\u043C \u043F\u043E\u0440\u044F\u0434\u043A\u0435 \u043E\u0442 \u043D\u0430\u0447\u0430\u043B\u0430. \u0420\u043E\u0437\u043E\u0432\u044B\u0439 \u0446\u0432\u0435\u0442 \u043E\u0437\u043D\u0430\u0447\u0430\u0435\u0442, \u0447\u0442\u043E \u043F\u0440\u043E\u0433\u043D\u043E\u0437 \u043D\u0438\u0436\u0435 \u043D\u0443\u043B\u044F. \xAB\u0414\u0432\u0438\u0436\u0435\u043D\u0438\u0435 \u043F\u043E \u0441\u0447\u0451\u0442\u0443\xBB - \u0442\u043E\u0442 \u0436\u0435 \u0440\u0430\u0441\u0447\u0451\u0442 \u0434\u043B\u044F \u0441\u0447\u0451\u0442\u0430, \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u043E\u0433\u043E \u0432 \u0432\u044B\u043F\u0430\u0434\u0430\u044E\u0449\u0435\u043C \u0441\u043F\u0438\u0441\u043A\u0435, \u0438\u043B\u0438 \u0434\u043B\u044F \xAB\u041D\u0430\u043B\u0438\u0447\u043D\u044B\u0445 \u0441\u0447\u0435\u0442\u043E\u0432\xBB - \u0441\u0443\u043C\u043C\u044B \u0432\u0441\u0435\u0445 \u0441\u0447\u0435\u0442\u043E\u0432, \u043A\u0440\u043E\u043C\u0435 \u043D\u0430\u043A\u043E\u043F\u0438\u0442\u0435\u043B\u044C\u043D\u044B\u0445 (\u043D\u0430\u0447\u0430\u043B\u044C\u043D\u044B\u0439 \u0431\u0430\u043B\u0430\u043D\u0441, \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438 \u0438 \u043F\u043B\u0430\u0442\u0435\u0436\u0438 \u0438 \u0434\u043E\u0445\u043E\u0434\u044B, \u043F\u0440\u0438\u0432\u044F\u0437\u0430\u043D\u043D\u044B\u0435 \u043A \u0441\u0447\u0451\u0442\u0443; \u0441\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u044B\u0435 \u043F\u0440\u043E\u0433\u043D\u043E\u0437\u044B \u043A \u043D\u0435\u043C\u0443 \u043D\u0435 \u043F\u0440\u0438\u043C\u0435\u043D\u044F\u044E\u0442\u0441\u044F). \u0412\u0430\u0448 \u043F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0439 \u0432\u044B\u0431\u043E\u0440 \u0437\u0430\u043F\u043E\u043C\u0438\u043D\u0430\u0435\u0442\u0441\u044F. \u0421\u0430\u043B\u044C\u0434\u043E - \u044D\u0442\u043E \u043E\u0431\u0449\u0438\u0439 \u0434\u043E\u0445\u043E\u0434 \u043C\u0438\u043D\u0443\u0441 \u043E\u0431\u0449\u0438\u0435 \u0440\u0430\u0441\u0445\u043E\u0434\u044B \u0437\u0430 \u043A\u0430\u0436\u0434\u044B\u0439 \u043F\u0435\u0440\u0438\u043E\u0434 (\u043E\u043D\u043E \u043E\u0442\u0440\u0438\u0446\u0430\u0442\u0435\u043B\u044C\u043D\u043E\u0435, \u0435\u0441\u043B\u0438 \u0432\u044B \u0442\u0440\u0430\u0442\u0438\u0442\u0435 \u0431\u043E\u043B\u044C\u0448\u0435, \u0447\u0435\u043C \u0437\u0430\u0440\u0430\u0431\u0430\u0442\u044B\u0432\u0430\u0435\u0442\u0435): \u044D\u0442\u043E \u0442\u043E, \u0432\u043E \u0447\u0442\u043E \u0441\u043A\u043B\u0430\u0434\u044B\u0432\u0430\u044E\u0442\u0441\u044F \u0434\u043E\u0445\u043E\u0434\u044B \u0438 \u0440\u0430\u0441\u0445\u043E\u0434\u044B, \u0430 \u043D\u0435 \u0434\u0435\u043D\u044C\u0433\u0438 \u0432 \u0431\u0430\u043D\u043A\u0435.",
  "Blue rows are forecast, not actual transactions. Change Spending - Recurring Payments or Earnings - Income (Net) to change them. Black rows are real transactions dated in this period.": "\u0421\u0438\u043D\u0438\u0435 \u0441\u0442\u0440\u043E\u043A\u0438 - \u044D\u0442\u043E \u043F\u0440\u043E\u0433\u043D\u043E\u0437, \u0430 \u043D\u0435 \u0440\u0435\u0430\u043B\u044C\u043D\u044B\u0435 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438. \u0427\u0442\u043E\u0431\u044B \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0438\u0445, \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u0435 \xAB\u0422\u0440\u0430\u0442\u044B - \u0420\u0435\u0433\u0443\u043B\u044F\u0440\u043D\u044B\u0435 \u043F\u043B\u0430\u0442\u0435\u0436\u0438\xBB \u0438\u043B\u0438 \xAB\u0417\u0430\u0440\u0430\u0431\u043E\u0442\u043E\u043A - \u0414\u043E\u0445\u043E\u0434 (\u0447\u0438\u0441\u0442\u044B\u0439)\xBB. \u0427\u0451\u0440\u043D\u044B\u0435 \u0441\u0442\u0440\u043E\u043A\u0438 - \u0440\u0435\u0430\u043B\u044C\u043D\u044B\u0435 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438 \u0441 \u0434\u0430\u0442\u043E\u0439 \u0432 \u044D\u0442\u043E\u043C \u043F\u0435\u0440\u0438\u043E\u0434\u0435.",
  "Blue {periods} are in the future: a forecast from {source}, plus any transactions you have already dated there. Click a cell for the details.": "\u0421\u0438\u043D\u0438\u0435 \u0441\u0442\u043E\u043B\u0431\u0446\u044B ({periods}) \u043E\u0442\u043D\u043E\u0441\u044F\u0442\u0441\u044F \u043A \u0431\u0443\u0434\u0443\u0449\u0435\u043C\u0443: \u044D\u0442\u043E \u043F\u0440\u043E\u0433\u043D\u043E\u0437 \u0438\u0437 \u0440\u0430\u0437\u0434\u0435\u043B\u0430 \xAB{source}\xBB \u043F\u043B\u044E\u0441 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438, \u043A\u043E\u0442\u043E\u0440\u044B\u0435 \u0432\u044B \u0443\u0436\u0435 \u0434\u0430\u0442\u0438\u0440\u043E\u0432\u0430\u043B\u0438 \u044D\u0442\u0438\u043C \u043F\u0435\u0440\u0438\u043E\u0434\u043E\u043C. \u041D\u0430\u0436\u043C\u0438\u0442\u0435 \u043D\u0430 \u044F\u0447\u0435\u0439\u043A\u0443, \u0447\u0442\u043E\u0431\u044B \u0443\u0432\u0438\u0434\u0435\u0442\u044C \u043F\u043E\u0434\u0440\u043E\u0431\u043D\u043E\u0441\u0442\u0438.",
  "By {unit}: the balance at the end of each {unit}. It is worked out day by day from the balances at the end of last month, using real transactions up to today and the forecast items dated after today. The month view nets the current month's forecast by category instead, so the two can differ for this month.": "\u0420\u0435\u0436\u0438\u043C \xAB{unit}\xBB: \u0431\u0430\u043B\u0430\u043D\u0441 \u043D\u0430 \u043A\u043E\u043D\u0435\u0446 \u043A\u0430\u0436\u0434\u043E\u0433\u043E \u043F\u0435\u0440\u0438\u043E\u0434\u0430. \u041E\u043D \u0432\u044B\u0447\u0438\u0441\u043B\u044F\u0435\u0442\u0441\u044F \u0434\u0435\u043D\u044C \u0437\u0430 \u0434\u043D\u0451\u043C \u043E\u0442 \u043E\u0441\u0442\u0430\u0442\u043A\u043E\u0432 \u043D\u0430 \u043A\u043E\u043D\u0435\u0446 \u043F\u0440\u043E\u0448\u043B\u043E\u0433\u043E \u043C\u0435\u0441\u044F\u0446\u0430 \u043F\u043E \u0440\u0435\u0430\u043B\u044C\u043D\u044B\u043C \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u044F\u043C \u0434\u043E \u0441\u0435\u0433\u043E\u0434\u043D\u044F\u0448\u043D\u0435\u0433\u043E \u0434\u043D\u044F \u0438 \u043F\u0443\u043D\u043A\u0442\u0430\u043C \u043F\u0440\u043E\u0433\u043D\u043E\u0437\u0430 \u043F\u043E\u0441\u043B\u0435 \u043D\u0435\u0433\u043E. \u0412 \u0440\u0435\u0436\u0438\u043C\u0435 \xAB\u043C\u0435\u0441\u044F\u0446\xBB \u0432\u043C\u0435\u0441\u0442\u043E \u044D\u0442\u043E\u0433\u043E \u0441\u0443\u043C\u043C\u0438\u0440\u0443\u0435\u0442\u0441\u044F \u043F\u0440\u043E\u0433\u043D\u043E\u0437 \u0442\u0435\u043A\u0443\u0449\u0435\u0433\u043E \u043C\u0435\u0441\u044F\u0446\u0430 \u043F\u043E \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F\u043C, \u043F\u043E\u044D\u0442\u043E\u043C\u0443 \u0434\u043B\u044F \u044D\u0442\u043E\u0433\u043E \u043C\u0435\u0441\u044F\u0446\u0430 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u044F \u043C\u043E\u0433\u0443\u0442 \u0440\u0430\u0437\u043B\u0438\u0447\u0430\u0442\u044C\u0441\u044F.",
  'By {unit}: the forecast covers the "Number of periods for forecast" {unit}s from today (up to {max}). Adjusting the current month\'s forecast is available by months.': "\u0420\u0435\u0436\u0438\u043C \xAB{unit}\xBB: \u043F\u0440\u043E\u0433\u043D\u043E\u0437 \u043E\u0445\u0432\u0430\u0442\u044B\u0432\u0430\u0435\u0442 \u0443\u043A\u0430\u0437\u0430\u043D\u043D\u043E\u0435 \u0432 \u043F\u043E\u043B\u0435 \xAB\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u043F\u0435\u0440\u0438\u043E\u0434\u043E\u0432 \u043F\u0440\u043E\u0433\u043D\u043E\u0437\u0430\xBB \u0447\u0438\u0441\u043B\u043E \u043F\u0435\u0440\u0438\u043E\u0434\u043E\u0432 \u043E\u0442 \u0441\u0435\u0433\u043E\u0434\u043D\u044F\u0448\u043D\u0435\u0433\u043E \u0434\u043D\u044F (\u043D\u0435 \u0431\u043E\u043B\u044C\u0448\u0435 {max}). \u041A\u043E\u0440\u0440\u0435\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u043F\u0440\u043E\u0433\u043D\u043E\u0437 \u0442\u0435\u043A\u0443\u0449\u0435\u0433\u043E \u043C\u0435\u0441\u044F\u0446\u0430 \u043C\u043E\u0436\u043D\u043E \u0442\u043E\u043B\u044C\u043A\u043E \u0432 \u0440\u0435\u0436\u0438\u043C\u0435 \xAB\u043C\u0435\u0441\u044F\u0446\u044B\xBB.",
  "Click a category to see its subcategories.": "\u041D\u0430\u0436\u043C\u0438\u0442\u0435 \u043D\u0430 \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044E, \u0447\u0442\u043E\u0431\u044B \u0443\u0432\u0438\u0434\u0435\u0442\u044C \u0435\u0451 \u043F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438.",
  "Click a plan value to adjust what you still expect this month (": "\u041D\u0430\u0436\u043C\u0438\u0442\u0435 \u043D\u0430 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435 \u043F\u043B\u0430\u043D\u0430, \u0447\u0442\u043E\u0431\u044B \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0442\u043E, \u0447\u0442\u043E \u0432\u044B \u0435\u0449\u0451 \u043E\u0436\u0438\u0434\u0430\u0435\u0442\u0435 \u0432 \u044D\u0442\u043E\u043C \u043C\u0435\u0441\u044F\u0446\u0435 (",
  "Click a row to edit it. Enter saves, Esc cancels. The forecast starts on the start date and repeats at the frequency until the end date, if there is one. Nothing is expected before the start date or after the end date.": "\u041D\u0430\u0436\u043C\u0438\u0442\u0435 \u043D\u0430 \u0441\u0442\u0440\u043E\u043A\u0443, \u0447\u0442\u043E\u0431\u044B \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0435\u0451. Enter \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u0435\u0442, Esc \u043E\u0442\u043C\u0435\u043D\u044F\u0435\u0442. \u041F\u0440\u043E\u0433\u043D\u043E\u0437 \u043D\u0430\u0447\u0438\u043D\u0430\u0435\u0442\u0441\u044F \u0441 \u0434\u0430\u0442\u044B \u043D\u0430\u0447\u0430\u043B\u0430 \u0438 \u043F\u043E\u0432\u0442\u043E\u0440\u044F\u0435\u0442\u0441\u044F \u0441 \u0437\u0430\u0434\u0430\u043D\u043D\u043E\u0439 \u043F\u0435\u0440\u0438\u043E\u0434\u0438\u0447\u043D\u043E\u0441\u0442\u044C\u044E \u0434\u043E \u0434\u0430\u0442\u044B \u043E\u043A\u043E\u043D\u0447\u0430\u043D\u0438\u044F, \u0435\u0441\u043B\u0438 \u043E\u043D\u0430 \u0435\u0441\u0442\u044C. \u0414\u043E \u0434\u0430\u0442\u044B \u043D\u0430\u0447\u0430\u043B\u0430 \u0438 \u043F\u043E\u0441\u043B\u0435 \u0434\u0430\u0442\u044B \u043E\u043A\u043E\u043D\u0447\u0430\u043D\u0438\u044F \u043D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043E\u0436\u0438\u0434\u0430\u0435\u0442\u0441\u044F.",
  "Click a row to edit it. Enter saves, Esc cancels. The forecast starts on the start date, repeats at the frequency, and stops after the end date. Next payment date is the first payment dated today or later (blank once the payment has ended). Per month is the monthly equivalent: weekly \xD7 52 \xF7 12, every 2 weeks \xD7 26 \xF7 12, twice a month \xD7 2, quarterly \xF7 3, twice a year \xF7 6, yearly \xF7 12, every 2 years \xF7 24, every 3 years \xF7 36.": "\u041D\u0430\u0436\u043C\u0438\u0442\u0435 \u043D\u0430 \u0441\u0442\u0440\u043E\u043A\u0443, \u0447\u0442\u043E\u0431\u044B \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0435\u0451. Enter \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u0435\u0442, Esc \u043E\u0442\u043C\u0435\u043D\u044F\u0435\u0442. \u041F\u0440\u043E\u0433\u043D\u043E\u0437 \u043D\u0430\u0447\u0438\u043D\u0430\u0435\u0442\u0441\u044F \u0441 \u0434\u0430\u0442\u044B \u043D\u0430\u0447\u0430\u043B\u0430, \u043F\u043E\u0432\u0442\u043E\u0440\u044F\u0435\u0442\u0441\u044F \u0441 \u0437\u0430\u0434\u0430\u043D\u043D\u043E\u0439 \u043F\u0435\u0440\u0438\u043E\u0434\u0438\u0447\u043D\u043E\u0441\u0442\u044C\u044E \u0438 \u0437\u0430\u043A\u0430\u043D\u0447\u0438\u0432\u0430\u0435\u0442\u0441\u044F \u043F\u043E\u0441\u043B\u0435 \u0434\u0430\u0442\u044B \u043E\u043A\u043E\u043D\u0447\u0430\u043D\u0438\u044F. \u0414\u0430\u0442\u0430 \u0441\u043B\u0435\u0434\u0443\u044E\u0449\u0435\u0433\u043E \u043F\u043B\u0430\u0442\u0435\u0436\u0430 - \u043F\u0435\u0440\u0432\u044B\u0439 \u043F\u043B\u0430\u0442\u0451\u0436 \u0441 \u0434\u0430\u0442\u043E\u0439 \u043D\u0435 \u0440\u0430\u043D\u044C\u0448\u0435 \u0441\u0435\u0433\u043E\u0434\u043D\u044F\u0448\u043D\u0435\u0439 (\u043F\u0443\u0441\u0442\u043E, \u0435\u0441\u043B\u0438 \u043F\u043B\u0430\u0442\u0451\u0436 \u0443\u0436\u0435 \u0437\u0430\u043A\u043E\u043D\u0447\u0438\u043B\u0441\u044F). \xAB\u0412 \u043C\u0435\u0441\u044F\u0446\xBB - \u043C\u0435\u0441\u044F\u0447\u043D\u044B\u0439 \u044D\u043A\u0432\u0438\u0432\u0430\u043B\u0435\u043D\u0442: \u0435\u0436\u0435\u043D\u0435\u0434\u0435\u043B\u044C\u043D\u043E \xD7 52 \xF7 12, \u0440\u0430\u0437 \u0432 2 \u043D\u0435\u0434\u0435\u043B\u0438 \xD7 26 \xF7 12, \u0434\u0432\u0430\u0436\u0434\u044B \u0432 \u043C\u0435\u0441\u044F\u0446 \xD7 2, \u0435\u0436\u0435\u043A\u0432\u0430\u0440\u0442\u0430\u043B\u044C\u043D\u043E \xF7 3, \u0434\u0432\u0430\u0436\u0434\u044B \u0432 \u0433\u043E\u0434 \xF7 6, \u0435\u0436\u0435\u0433\u043E\u0434\u043D\u043E \xF7 12, \u0440\u0430\u0437 \u0432 2 \u0433\u043E\u0434\u0430 \xF7 24, \u0440\u0430\u0437 \u0432 3 \u0433\u043E\u0434\u0430 \xF7 36.",
  "Monthly equivalents: weekly \xD7 52 \xF7 12, every 2 weeks \xD7 26 \xF7 12, twice a month \xD7 2, quarterly \xF7 3, twice a year \xF7 6, yearly \xF7 12, every 2 years \xF7 24, every 3 years \xF7 36.": "\u041C\u0435\u0441\u044F\u0447\u043D\u044B\u0435 \u044D\u043A\u0432\u0438\u0432\u0430\u043B\u0435\u043D\u0442\u044B: \u0435\u0436\u0435\u043D\u0435\u0434\u0435\u043B\u044C\u043D\u043E \xD7 52 \xF7 12, \u0440\u0430\u0437 \u0432 2 \u043D\u0435\u0434\u0435\u043B\u0438 \xD7 26 \xF7 12, \u0434\u0432\u0430\u0436\u0434\u044B \u0432 \u043C\u0435\u0441\u044F\u0446 \xD7 2, \u0435\u0436\u0435\u043A\u0432\u0430\u0440\u0442\u0430\u043B\u044C\u043D\u043E \xF7 3, \u0434\u0432\u0430\u0436\u0434\u044B \u0432 \u0433\u043E\u0434 \xF7 6, \u0435\u0436\u0435\u0433\u043E\u0434\u043D\u043E \xF7 12, \u0440\u0430\u0437 \u0432 2 \u0433\u043E\u0434\u0430 \xF7 24, \u0440\u0430\u0437 \u0432 3 \u0433\u043E\u0434\u0430 \xF7 36.",
  "Click a subcategory to rename it. Enter saves, Esc cancels.": "\u041D\u0430\u0436\u043C\u0438\u0442\u0435 \u043D\u0430 \u043F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044E, \u0447\u0442\u043E\u0431\u044B \u043F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u043E\u0432\u0430\u0442\u044C \u0435\u0451. Enter \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u0435\u0442, Esc \u043E\u0442\u043C\u0435\u043D\u044F\u0435\u0442.",
  "Click a transaction to edit it. Enter saves, Esc cancels.": "\u041D\u0430\u0436\u043C\u0438\u0442\u0435 \u043D\u0430 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u044E, \u0447\u0442\u043E\u0431\u044B \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0435\u0451. Enter \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u0435\u0442, Esc \u043E\u0442\u043C\u0435\u043D\u044F\u0435\u0442.",
  "Click a type to rename it. Enter saves, Esc cancels. A type that bank accounts use cannot be deleted.": "\u041D\u0430\u0436\u043C\u0438\u0442\u0435 \u043D\u0430 \u0442\u0438\u043F, \u0447\u0442\u043E\u0431\u044B \u043F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u043E\u0432\u0430\u0442\u044C \u0435\u0433\u043E. Enter \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u0435\u0442, Esc \u043E\u0442\u043C\u0435\u043D\u044F\u0435\u0442. \u0422\u0438\u043F, \u043A\u043E\u0442\u043E\u0440\u044B\u0439 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u044E\u0442 \u0431\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0435 \u0441\u0447\u0435\u0442\u0430, \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u043D\u0435\u043B\u044C\u0437\u044F.",
  'Current balance is the account\'s initial balance plus all its real transactions through today ({to}). Transactions dated after today are not counted yet. Change an initial balance in "Bank accounts". Accounts of type Saving, Stock, Retirement and Cryptocurrency are listed under Savings, all others under Cash accounts. Click a balance to see the last transactions. Accounts with a zero balance are not listed{hidden}.': "\u0422\u0435\u043A\u0443\u0449\u0438\u0439 \u0431\u0430\u043B\u0430\u043D\u0441 - \u044D\u0442\u043E \u043D\u0430\u0447\u0430\u043B\u044C\u043D\u044B\u0439 \u0431\u0430\u043B\u0430\u043D\u0441 \u0441\u0447\u0451\u0442\u0430 \u043F\u043B\u044E\u0441 \u0432\u0441\u0435 \u0435\u0433\u043E \u0440\u0435\u0430\u043B\u044C\u043D\u044B\u0435 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438 \u043F\u043E \u0441\u0435\u0433\u043E\u0434\u043D\u044F\u0448\u043D\u0438\u0439 \u0434\u0435\u043D\u044C ({to}). \u0422\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438 \u0441 \u0431\u043E\u043B\u0435\u0435 \u043F\u043E\u0437\u0434\u043D\u0435\u0439 \u0434\u0430\u0442\u043E\u0439 \u043F\u043E\u043A\u0430 \u043D\u0435 \u0443\u0447\u0438\u0442\u044B\u0432\u0430\u044E\u0442\u0441\u044F. \u041D\u0430\u0447\u0430\u043B\u044C\u043D\u044B\u0439 \u0431\u0430\u043B\u0430\u043D\u0441 \u043C\u0435\u043D\u044F\u0435\u0442\u0441\u044F \u0432 \u0440\u0430\u0437\u0434\u0435\u043B\u0435 \xAB\u0411\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0435 \u0441\u0447\u0435\u0442\u0430\xBB. \u0421\u0447\u0435\u0442\u0430 \u0442\u0438\u043F\u0430 Saving, Stock, Retirement \u0438 Cryptocurrency \u043F\u043E\u043A\u0430\u0437\u0430\u043D\u044B \u0432 \xAB\u041D\u0430\u043A\u043E\u043F\u043B\u0435\u043D\u0438\u044F\u0445\xBB, \u0432\u0441\u0435 \u043E\u0441\u0442\u0430\u043B\u044C\u043D\u044B\u0435 - \u0432 \xAB\u041D\u0430\u043B\u0438\u0447\u043D\u044B\u0445 \u0441\u0447\u0435\u0442\u0430\u0445\xBB. \u041D\u0430\u0436\u043C\u0438\u0442\u0435 \u043D\u0430 \u0431\u0430\u043B\u0430\u043D\u0441, \u0447\u0442\u043E\u0431\u044B \u0443\u0432\u0438\u0434\u0435\u0442\u044C \u043F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0435 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438. \u0421\u0447\u0435\u0442\u0430 \u0441 \u043D\u0443\u043B\u0435\u0432\u044B\u043C \u0431\u0430\u043B\u0430\u043D\u0441\u043E\u043C \u043D\u0435 \u043F\u043E\u043A\u0430\u0437\u044B\u0432\u0430\u044E\u0442\u0441\u044F{hidden}.",
  "Each slice is the size of a {entity}'s {noun} amount {period} ({sign}). Transfers are not included.": "\u0420\u0430\u0437\u043C\u0435\u0440 \u043A\u0430\u0436\u0434\u043E\u0433\u043E \u0441\u0435\u043A\u0442\u043E\u0440\u0430 - \u0441\u0443\u043C\u043C\u0430 ({noun}) \u043F\u043E {entity} {period} ({sign}). \u041F\u0435\u0440\u0435\u0432\u043E\u0434\u044B \u043D\u0435 \u0443\u0447\u0438\u0442\u044B\u0432\u0430\u044E\u0442\u0441\u044F.",
  "expenses are negative in the tables": "\u0432 \u0442\u0430\u0431\u043B\u0438\u0446\u0430\u0445 \u0440\u0430\u0441\u0445\u043E\u0434\u044B \u043E\u0442\u0440\u0438\u0446\u0430\u0442\u0435\u043B\u044C\u043D\u044B\u0435",
  "income is positive": "\u0434\u043E\u0445\u043E\u0434\u044B \u043F\u043E\u043B\u043E\u0436\u0438\u0442\u0435\u043B\u044C\u043D\u044B\u0435",
  "Hover a slice for its amount.": "\u041D\u0430\u0432\u0435\u0434\u0438\u0442\u0435 \u043A\u0443\u0440\u0441\u043E\u0440 \u043D\u0430 \u0441\u0435\u043A\u0442\u043E\u0440, \u0447\u0442\u043E\u0431\u044B \u0443\u0432\u0438\u0434\u0435\u0442\u044C \u0441\u0443\u043C\u043C\u0443.",
  "{plural} under 2% of the total are added up in the grey slice; the list shows all of them.": "{plural} \u043C\u0435\u043D\u044C\u0448\u0435 2% \u043E\u0442 \u043E\u0431\u0449\u0435\u0439 \u0441\u0443\u043C\u043C\u044B \u043E\u0431\u044A\u0435\u0434\u0438\u043D\u0435\u043D\u044B \u0432 \u0441\u0435\u0440\u044B\u0439 \u0441\u0435\u043A\u0442\u043E\u0440; \u0432 \u0441\u043F\u0438\u0441\u043A\u0435 \u043F\u043E\u043A\u0430\u0437\u0430\u043D\u044B \u0432\u0441\u0435.",
  "Category": "\u041A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F",
  "Categories ": "\u041A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438",
  "Everything paid on the loans each month": "\u0412\u0441\u0451, \u0447\u0442\u043E \u0432\u044B\u043F\u043B\u0430\u0447\u0438\u0432\u0430\u0435\u0442\u0441\u044F \u043F\u043E \u043A\u0440\u0435\u0434\u0438\u0442\u0430\u043C \u043A\u0430\u0436\u0434\u044B\u0439 \u043C\u0435\u0441\u044F\u0446",
  "Everything real (fact) up to now, all time": "\u0412\u0441\u0451 \u0440\u0435\u0430\u043B\u044C\u043D\u043E\u0435 (\u0444\u0430\u043A\u0442) \u0434\u043E \u0441\u0435\u0433\u043E\u0434\u043D\u044F\u0448\u043D\u0435\u0433\u043E \u0434\u043D\u044F, \u0437\u0430 \u0432\u0441\u0451 \u0432\u0440\u0435\u043C\u044F",
  "Of the combined initial amount": "\u041E\u0442 \u043E\u0431\u0449\u0435\u0439 \u043D\u0430\u0447\u0430\u043B\u044C\u043D\u043E\u0439 \u0441\u0443\u043C\u043C\u044B",
  "Expenses and income per {noun}, {n} {nouns}. Expenses {e}, income {i}.": "\u0420\u0430\u0441\u0445\u043E\u0434\u044B \u0438 \u0434\u043E\u0445\u043E\u0434\u044B \u043F\u043E \u043F\u0435\u0440\u0438\u043E\u0434\u0430\u043C ({noun}), {n} {nouns}. \u0420\u0430\u0441\u0445\u043E\u0434\u044B {e}, \u0434\u043E\u0445\u043E\u0434\u044B {i}.",
  "{name} per {noun} by size, {n} {nouns} up to the current one. Total {total}.": "{name} \u043F\u043E \u043F\u0435\u0440\u0438\u043E\u0434\u0430\u043C ({noun}) \u043F\u043E \u0432\u0435\u043B\u0438\u0447\u0438\u043D\u0435, {n} {nouns} \u0434\u043E \u0442\u0435\u043A\u0443\u0449\u0435\u0433\u043E. \u0418\u0442\u043E\u0433\u043E {total}.",
  "{noun} by {entity}, total {total}": "{noun} \u043F\u043E {entity}, \u0438\u0442\u043E\u0433\u043E {total}",
  "From the current {unit} on, the lowest is {low} in {lowMonth} and the highest is {high} in {highMonth}. Last {unit}: {last} in {lastMonth}. The black dot is the current {unit}, grey dots are past ones (the dashed line marks where the past ends); pink marks cash below zero. Hover a point for its value.": "\u041D\u0430\u0447\u0438\u043D\u0430\u044F \u0441 \u0442\u0435\u043A\u0443\u0449\u0435\u0433\u043E \u043F\u0435\u0440\u0438\u043E\u0434\u0430 ({unit}), \u043C\u0438\u043D\u0438\u043C\u0443\u043C {low} ({lowMonth}), \u043C\u0430\u043A\u0441\u0438\u043C\u0443\u043C {high} ({highMonth}). \u041F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0439 \u043F\u0435\u0440\u0438\u043E\u0434: {last} ({lastMonth}). \u0427\u0451\u0440\u043D\u0430\u044F \u0442\u043E\u0447\u043A\u0430 - \u0442\u0435\u043A\u0443\u0449\u0438\u0439 \u043F\u0435\u0440\u0438\u043E\u0434, \u0441\u0435\u0440\u044B\u0435 \u0442\u043E\u0447\u043A\u0438 - \u043F\u0440\u043E\u0448\u043B\u044B\u0435 (\u043F\u0443\u043D\u043A\u0442\u0438\u0440\u043D\u0430\u044F \u043B\u0438\u043D\u0438\u044F \u043F\u043E\u043A\u0430\u0437\u044B\u0432\u0430\u0435\u0442, \u0433\u0434\u0435 \u0437\u0430\u043A\u0430\u043D\u0447\u0438\u0432\u0430\u0435\u0442\u0441\u044F \u043F\u0440\u043E\u0448\u043B\u043E\u0435); \u0440\u043E\u0437\u043E\u0432\u044B\u043C \u043E\u0442\u043C\u0435\u0447\u0435\u043D\u044B \u0434\u0435\u043D\u044C\u0433\u0438 \u043D\u0438\u0436\u0435 \u043D\u0443\u043B\u044F. \u041D\u0430\u0432\u0435\u0434\u0438\u0442\u0435 \u043A\u0443\u0440\u0441\u043E\u0440 \u043D\u0430 \u0442\u043E\u0447\u043A\u0443, \u0447\u0442\u043E\u0431\u044B \u0443\u0432\u0438\u0434\u0435\u0442\u044C \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435.",
  "Nothing to chart yet. Add Spending - Recurring Payments or Earnings - Income (Net), and set the number of forecast months.": "\u041F\u043E\u043A\u0430 \u043D\u0435\u0447\u0435\u0433\u043E \u043F\u043E\u043A\u0430\u0437\u044B\u0432\u0430\u0442\u044C. \u0414\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \xAB\u0422\u0440\u0430\u0442\u044B - \u0420\u0435\u0433\u0443\u043B\u044F\u0440\u043D\u044B\u0435 \u043F\u043B\u0430\u0442\u0435\u0436\u0438\xBB \u0438\u043B\u0438 \xAB\u0417\u0430\u0440\u0430\u0431\u043E\u0442\u043E\u043A - \u0414\u043E\u0445\u043E\u0434 (\u0447\u0438\u0441\u0442\u044B\u0439)\xBB \u0438 \u0437\u0430\u0434\u0430\u0439\u0442\u0435 \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u043C\u0435\u0441\u044F\u0446\u0435\u0432 \u043F\u0440\u043E\u0433\u043D\u043E\u0437\u0430.",
  'No cash accounts yet. Add one with "Bank accounts".': "\u041D\u0430\u043B\u0438\u0447\u043D\u044B\u0445 \u0441\u0447\u0435\u0442\u043E\u0432 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442. \u0414\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u0441\u0447\u0451\u0442 \u0447\u0435\u0440\u0435\u0437 \xAB\u0411\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0435 \u0441\u0447\u0435\u0442\u0430\xBB.",
  "No savings accounts yet. Give an account the type Saving, Stock, Retirement or Cryptocurrency.": "\u041D\u0430\u043A\u043E\u043F\u0438\u0442\u0435\u043B\u044C\u043D\u044B\u0445 \u0441\u0447\u0435\u0442\u043E\u0432 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442. \u0417\u0430\u0434\u0430\u0439\u0442\u0435 \u0441\u0447\u0451\u0442\u0443 \u0442\u0438\u043F Saving, Stock, Retirement \u0438\u043B\u0438 Cryptocurrency.",
  "All cash accounts have a zero balance.": "\u041D\u0430 \u0432\u0441\u0435\u0445 \u043D\u0430\u043B\u0438\u0447\u043D\u044B\u0445 \u0441\u0447\u0435\u0442\u0430\u0445 \u043D\u0443\u043B\u0435\u0432\u043E\u0439 \u0431\u0430\u043B\u0430\u043D\u0441.",
  "All savings accounts have a zero balance.": "\u041D\u0430 \u0432\u0441\u0435\u0445 \u043D\u0430\u043A\u043E\u043F\u0438\u0442\u0435\u043B\u044C\u043D\u044B\u0445 \u0441\u0447\u0435\u0442\u0430\u0445 \u043D\u0443\u043B\u0435\u0432\u043E\u0439 \u0431\u0430\u043B\u0430\u043D\u0441.",
  "No account types yet.": "\u0422\u0438\u043F\u043E\u0432 \u0441\u0447\u0435\u0442\u043E\u0432 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442.",
  "No data yet.": "\u0414\u0430\u043D\u043D\u044B\u0445 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442.",
  "No income yet.": "\u0414\u043E\u0445\u043E\u0434\u043E\u0432 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442.",
  "No loans yet. Add one below.": "\u041A\u0440\u0435\u0434\u0438\u0442\u043E\u0432 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442. \u0414\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u043D\u0438\u0436\u0435.",
  "No monthly payments yet.": "\u0415\u0436\u0435\u043C\u0435\u0441\u044F\u0447\u043D\u044B\u0445 \u043F\u043B\u0430\u0442\u0435\u0436\u0435\u0439 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442.",
  "No subcategories yet.": "\u041F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0439 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442.",
  'No real {noun} yet this month. Choose "Fact + Plan" to see what is expected.': "\u0412 \u044D\u0442\u043E\u043C \u043C\u0435\u0441\u044F\u0446\u0435 \u0440\u0435\u0430\u043B\u044C\u043D\u044B\u0445 \u0434\u0430\u043D\u043D\u044B\u0445 ({noun}) \u043F\u043E\u043A\u0430 \u043D\u0435\u0442. \u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \xAB\u0424\u0430\u043A\u0442 + \u041F\u043B\u0430\u043D\xBB, \u0447\u0442\u043E\u0431\u044B \u0443\u0432\u0438\u0434\u0435\u0442\u044C \u043E\u0436\u0438\u0434\u0430\u0435\u043C\u043E\u0435.",
  "No {noun} {period}.": "\u041D\u0435\u0442 \u0434\u0430\u043D\u043D\u044B\u0445 ({noun}) {period}.",
  "Nothing expected for this month yet.": "\u041D\u0430 \u044D\u0442\u043E\u0442 \u043C\u0435\u0441\u044F\u0446 \u043F\u043E\u043A\u0430 \u043D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043E\u0436\u0438\u0434\u0430\u0435\u0442\u0441\u044F.",
  "Nothing is forecast here.": "\u0417\u0434\u0435\u0441\u044C \u043D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043F\u0440\u043E\u0433\u043D\u043E\u0437\u0438\u0440\u0443\u0435\u0442\u0441\u044F.",
  "Only the newest 500 are listed: narrow the period to see the rest.": "\u041F\u043E\u043A\u0430\u0437\u0430\u043D\u044B \u0442\u043E\u043B\u044C\u043A\u043E 500 \u0441\u0430\u043C\u044B\u0445 \u043D\u043E\u0432\u044B\u0445: \u0441\u0443\u0437\u044C\u0442\u0435 \u043F\u0435\u0440\u0438\u043E\u0434, \u0447\u0442\u043E\u0431\u044B \u0443\u0432\u0438\u0434\u0435\u0442\u044C \u043E\u0441\u0442\u0430\u043B\u044C\u043D\u044B\u0435.",
  "Only the newest {n} transactions are counted.": "\u0423\u0447\u0438\u0442\u044B\u0432\u0430\u044E\u0442\u0441\u044F \u0442\u043E\u043B\u044C\u043A\u043E \u0441\u0430\u043C\u044B\u0435 \u043D\u043E\u0432\u044B\u0435 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438: {n}.",
  'Over these {n} {nouns}: income {i}, expenses {e}, net {net}. Past {pastNouns} are what really happened. The current {noun} (grey band) is Fact + Plan. Lighter columns are plan: the forecast from Spending - Recurring Payments and Earnings - Income (Net), plus anything already dated there. Both are drawn by size so you can compare them; hover a pair for the exact amounts (expenses are negative). How far forward you can go follows "Number of periods for forecast".': "\u0417\u0430 \u044D\u0442\u0438 {n} {nouns}: \u0434\u043E\u0445\u043E\u0434\u044B {i}, \u0440\u0430\u0441\u0445\u043E\u0434\u044B {e}, \u0438\u0442\u043E\u0433\u043E {net}. \u041F\u0440\u043E\u0448\u0435\u0434\u0448\u0438\u0435 \u043F\u0435\u0440\u0438\u043E\u0434\u044B - \u044D\u0442\u043E \u0442\u043E, \u0447\u0442\u043E \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0442\u0435\u043B\u044C\u043D\u043E \u043F\u0440\u043E\u0438\u0437\u043E\u0448\u043B\u043E. \u0422\u0435\u043A\u0443\u0449\u0438\u0439 \u043F\u0435\u0440\u0438\u043E\u0434 ({noun}, \u0441\u0435\u0440\u0430\u044F \u043F\u043E\u043B\u043E\u0441\u0430) - \u044D\u0442\u043E \xAB\u0424\u0430\u043A\u0442 + \u041F\u043B\u0430\u043D\xBB. \u0411\u043E\u043B\u0435\u0435 \u0441\u0432\u0435\u0442\u043B\u044B\u0435 \u0441\u0442\u043E\u043B\u0431\u0446\u044B - \u043F\u043B\u0430\u043D: \u043F\u0440\u043E\u0433\u043D\u043E\u0437 \u0438\u0437 \xAB\u0422\u0440\u0430\u0442\u044B - \u0420\u0435\u0433\u0443\u043B\u044F\u0440\u043D\u044B\u0435 \u043F\u043B\u0430\u0442\u0435\u0436\u0438\xBB \u0438 \xAB\u0417\u0430\u0440\u0430\u0431\u043E\u0442\u043E\u043A - \u0414\u043E\u0445\u043E\u0434 (\u0447\u0438\u0441\u0442\u044B\u0439)\xBB \u043F\u043B\u044E\u0441 \u0432\u0441\u0451, \u0447\u0442\u043E \u0443\u0436\u0435 \u0434\u0430\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u043E \u044D\u0442\u0438\u043C \u043F\u0435\u0440\u0438\u043E\u0434\u043E\u043C. \u041E\u0431\u0430 \u043F\u043E\u043A\u0430\u0437\u0430\u043D\u044B \u043F\u043E \u0432\u0435\u043B\u0438\u0447\u0438\u043D\u0435, \u0447\u0442\u043E\u0431\u044B \u0438\u0445 \u043C\u043E\u0436\u043D\u043E \u0431\u044B\u043B\u043E \u0441\u0440\u0430\u0432\u043D\u0438\u0442\u044C; \u043D\u0430\u0432\u0435\u0434\u0438\u0442\u0435 \u043A\u0443\u0440\u0441\u043E\u0440 \u043D\u0430 \u043F\u0430\u0440\u0443 \u0441\u0442\u043E\u043B\u0431\u0446\u043E\u0432, \u0447\u0442\u043E\u0431\u044B \u0443\u0432\u0438\u0434\u0435\u0442\u044C \u0442\u043E\u0447\u043D\u044B\u0435 \u0441\u0443\u043C\u043C\u044B (\u0440\u0430\u0441\u0445\u043E\u0434\u044B \u043E\u0442\u0440\u0438\u0446\u0430\u0442\u0435\u043B\u044C\u043D\u044B\u0435). \u041D\u0430\u0441\u043A\u043E\u043B\u044C\u043A\u043E \u0434\u0430\u043B\u0435\u043A\u043E \u0432\u043F\u0435\u0440\u0451\u0434 \u043C\u043E\u0436\u043D\u043E \u0441\u043C\u043E\u0442\u0440\u0435\u0442\u044C, \u043E\u043F\u0440\u0435\u0434\u0435\u043B\u044F\u0435\u0442 \u043F\u043E\u043B\u0435 \xAB\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u043F\u0435\u0440\u0438\u043E\u0434\u043E\u0432 \u043F\u0440\u043E\u0433\u043D\u043E\u0437\u0430\xBB.",
  "Paid off is the initial amount minus the current balance, and as a percentage of the initial amount. The Total row adds the amounts up, its percentage is of the combined initial amount, and its interest rate is the average weighted by what is still owed. Click a loan to edit it (Enter saves, Esc cancels). The monthly payment, the description and the end date are optional.": "\xAB\u041F\u043E\u0433\u0430\u0448\u0435\u043D\u043E\xBB - \u044D\u0442\u043E \u043D\u0430\u0447\u0430\u043B\u044C\u043D\u0430\u044F \u0441\u0443\u043C\u043C\u0430 \u043C\u0438\u043D\u0443\u0441 \u0442\u0435\u043A\u0443\u0449\u0438\u0439 \u0431\u0430\u043B\u0430\u043D\u0441, \u0430 \u0442\u0430\u043A\u0436\u0435 \u0435\u0451 \u0434\u043E\u043B\u044F \u0432 \u043F\u0440\u043E\u0446\u0435\u043D\u0442\u0430\u0445 \u043E\u0442 \u043D\u0430\u0447\u0430\u043B\u044C\u043D\u043E\u0439 \u0441\u0443\u043C\u043C\u044B. \u0421\u0442\u0440\u043E\u043A\u0430 \xAB\u0418\u0442\u043E\u0433\u043E\xBB \u0441\u043A\u043B\u0430\u0434\u044B\u0432\u0430\u0435\u0442 \u0441\u0443\u043C\u043C\u044B, \u0435\u0451 \u043F\u0440\u043E\u0446\u0435\u043D\u0442 \u0441\u0447\u0438\u0442\u0430\u0435\u0442\u0441\u044F \u043E\u0442 \u043E\u0431\u0449\u0435\u0439 \u043D\u0430\u0447\u0430\u043B\u044C\u043D\u043E\u0439 \u0441\u0443\u043C\u043C\u044B, \u0430 \u043F\u0440\u043E\u0446\u0435\u043D\u0442\u043D\u0430\u044F \u0441\u0442\u0430\u0432\u043A\u0430 - \u0441\u0440\u0435\u0434\u043D\u0435\u0435, \u0432\u0437\u0432\u0435\u0448\u0435\u043D\u043D\u043E\u0435 \u043F\u043E \u043E\u0441\u0442\u0430\u0442\u043A\u0443 \u0434\u043E\u043B\u0433\u0430. \u041D\u0430\u0436\u043C\u0438\u0442\u0435 \u043D\u0430 \u043A\u0440\u0435\u0434\u0438\u0442, \u0447\u0442\u043E\u0431\u044B \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0435\u0433\u043E (Enter \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u0435\u0442, Esc \u043E\u0442\u043C\u0435\u043D\u044F\u0435\u0442). \u0415\u0436\u0435\u043C\u0435\u0441\u044F\u0447\u043D\u044B\u0439 \u043F\u043B\u0430\u0442\u0451\u0436, \u043E\u043F\u0438\u0441\u0430\u043D\u0438\u0435 \u0438 \u0434\u0430\u0442\u0430 \u043E\u043A\u043E\u043D\u0447\u0430\u043D\u0438\u044F \u043D\u0435\u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u044B.",
  "Real amounts only (fact), over all time up to now.": "\u0422\u043E\u043B\u044C\u043A\u043E \u0440\u0435\u0430\u043B\u044C\u043D\u044B\u0435 \u0441\u0443\u043C\u043C\u044B (\u0444\u0430\u043A\u0442) \u0437\u0430 \u0432\u0441\u0451 \u0432\u0440\u0435\u043C\u044F \u0434\u043E \u0441\u0435\u0433\u043E\u0434\u043D\u044F\u0448\u043D\u0435\u0433\u043E \u0434\u043D\u044F.",
  "The current month counts Fact + Plan and later months the forecast.": "\u0422\u0435\u043A\u0443\u0449\u0438\u0439 \u043C\u0435\u0441\u044F\u0446 \u0441\u0447\u0438\u0442\u0430\u0435\u0442\u0441\u044F \u043A\u0430\u043A \xAB\u0424\u0430\u043A\u0442 + \u041F\u043B\u0430\u043D\xBB, \u0430 \u043F\u043E\u0441\u043B\u0435\u0434\u0443\u044E\u0449\u0438\u0435 - \u043F\u043E \u043F\u0440\u043E\u0433\u043D\u043E\u0437\u0443.",
  "Starting from the current total and adding the forecast payments and income dated after today (Spending - Recurring Payments and Earnings - Income (Net)) for the cash accounts, this is the first day from which the total stays above zero (a day it goes above zero and then falls back does not count). Real transactions dated in the future are not included.": "\u0418\u0441\u0445\u043E\u0434\u044F \u0438\u0437 \u0442\u0435\u043A\u0443\u0449\u0435\u0433\u043E \u0438\u0442\u043E\u0433\u0430 \u0438 \u0434\u043E\u0431\u0430\u0432\u043B\u044F\u044F \u043F\u0440\u043E\u0433\u043D\u043E\u0437\u043D\u044B\u0435 \u043F\u043B\u0430\u0442\u0435\u0436\u0438 \u0438 \u0434\u043E\u0445\u043E\u0434\u044B \u043F\u043E \u043D\u0430\u043B\u0438\u0447\u043D\u044B\u043C \u0441\u0447\u0435\u0442\u0430\u043C \u0441 \u0434\u0430\u0442\u043E\u0439 \u043F\u043E\u0441\u043B\u0435 \u0441\u0435\u0433\u043E\u0434\u043D\u044F\u0448\u043D\u0435\u0439 (\xAB\u0422\u0440\u0430\u0442\u044B - \u0420\u0435\u0433\u0443\u043B\u044F\u0440\u043D\u044B\u0435 \u043F\u043B\u0430\u0442\u0435\u0436\u0438\xBB \u0438 \xAB\u0417\u0430\u0440\u0430\u0431\u043E\u0442\u043E\u043A - \u0414\u043E\u0445\u043E\u0434 (\u0447\u0438\u0441\u0442\u044B\u0439)\xBB), \u044D\u0442\u043E \u043F\u0435\u0440\u0432\u044B\u0439 \u0434\u0435\u043D\u044C, \u043D\u0430\u0447\u0438\u043D\u0430\u044F \u0441 \u043A\u043E\u0442\u043E\u0440\u043E\u0433\u043E \u0438\u0442\u043E\u0433 \u043E\u0441\u0442\u0430\u0451\u0442\u0441\u044F \u0432\u044B\u0448\u0435 \u043D\u0443\u043B\u044F (\u0434\u0435\u043D\u044C, \u043A\u043E\u0433\u0434\u0430 \u043E\u043D \u043F\u043E\u0434\u043D\u0438\u043C\u0430\u0435\u0442\u0441\u044F \u0432\u044B\u0448\u0435 \u043D\u0443\u043B\u044F, \u0430 \u043F\u043E\u0442\u043E\u043C \u0441\u043D\u043E\u0432\u0430 \u043F\u0430\u0434\u0430\u0435\u0442, \u043D\u0435 \u0441\u0447\u0438\u0442\u0430\u0435\u0442\u0441\u044F). \u0420\u0435\u0430\u043B\u044C\u043D\u044B\u0435 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438 \u0441 \u0434\u0430\u0442\u043E\u0439 \u0432 \u0431\u0443\u0434\u0443\u0449\u0435\u043C \u043D\u0435 \u0443\u0447\u0438\u0442\u044B\u0432\u0430\u044E\u0442\u0441\u044F.",
  "This category has no subcategories. Add them in Categories.": "\u0423 \u044D\u0442\u043E\u0439 \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438 \u043D\u0435\u0442 \u043F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0439. \u0414\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u0438\u0445 \u0432 \u0440\u0430\u0437\u0434\u0435\u043B\u0435 \xAB\u041A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438\xBB.",
  "This month is in the future: a forecast from {source}, plus any transactions you have already dated in it.": "\u042D\u0442\u043E\u0442 \u043C\u0435\u0441\u044F\u0446 \u0432 \u0431\u0443\u0434\u0443\u0449\u0435\u043C: \u043F\u0440\u043E\u0433\u043D\u043E\u0437 \u0438\u0437 \u0440\u0430\u0437\u0434\u0435\u043B\u0430 \xAB{source}\xBB \u043F\u043B\u044E\u0441 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438, \u043A\u043E\u0442\u043E\u0440\u044B\u0435 \u0432\u044B \u0443\u0436\u0435 \u0434\u0430\u0442\u0438\u0440\u043E\u0432\u0430\u043B\u0438 \u044D\u0442\u0438\u043C \u043C\u0435\u0441\u044F\u0446\u0435\u043C.",
  "Total income minus total expenses of the period (the two Total rows of the Income and Expenses tables; the current period is Fact + Plan). Transfers are not included.": "\u041E\u0431\u0449\u0438\u0439 \u0434\u043E\u0445\u043E\u0434 \u043C\u0438\u043D\u0443\u0441 \u043E\u0431\u0449\u0438\u0435 \u0440\u0430\u0441\u0445\u043E\u0434\u044B \u0437\u0430 \u043F\u0435\u0440\u0438\u043E\u0434 (\u0434\u0432\u0435 \u0441\u0442\u0440\u043E\u043A\u0438 \xAB\u0418\u0442\u043E\u0433\u043E\xBB \u0442\u0430\u0431\u043B\u0438\u0446 \u0434\u043E\u0445\u043E\u0434\u043E\u0432 \u0438 \u0440\u0430\u0441\u0445\u043E\u0434\u043E\u0432; \u0442\u0435\u043A\u0443\u0449\u0438\u0439 \u043F\u0435\u0440\u0438\u043E\u0434 - \xAB\u0424\u0430\u043A\u0442 + \u041F\u043B\u0430\u043D\xBB). \u041F\u0435\u0440\u0435\u0432\u043E\u0434\u044B \u043D\u0435 \u0443\u0447\u0438\u0442\u044B\u0432\u0430\u044E\u0442\u0441\u044F.",
  "Transfers are not included.": "\u041F\u0435\u0440\u0435\u0432\u043E\u0434\u044B \u043D\u0435 \u0443\u0447\u0438\u0442\u044B\u0432\u0430\u044E\u0442\u0441\u044F.",
  "What is still expected, category by category. Categories already over their forecast (pink) add nothing.": "\u0427\u0442\u043E \u0435\u0449\u0451 \u043E\u0436\u0438\u0434\u0430\u0435\u0442\u0441\u044F \u043F\u043E \u043A\u0430\u0436\u0434\u043E\u0439 \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438. \u041A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438, \u0443\u0436\u0435 \u043F\u0440\u0435\u0432\u044B\u0441\u0438\u0432\u0448\u0438\u0435 \u043F\u0440\u043E\u0433\u043D\u043E\u0437 (\u0440\u043E\u0437\u043E\u0432\u044B\u0435), \u043D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u0434\u043E\u0431\u0430\u0432\u043B\u044F\u044E\u0442.",
  "You adjusted this category's forecast, but adjustments are not split by subcategory: the Fact + Plan amounts here use the calculated forecast, so they may not add up to the category's amount.": "\u0412\u044B \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0438 \u043F\u0440\u043E\u0433\u043D\u043E\u0437 \u044D\u0442\u043E\u0439 \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438, \u043D\u043E \u043A\u043E\u0440\u0440\u0435\u043A\u0442\u0438\u0440\u043E\u0432\u043A\u0438 \u043D\u0435 \u0434\u0435\u043B\u044F\u0442\u0441\u044F \u043F\u043E \u043F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F\u043C: \u0441\u0443\u043C\u043C\u044B \xAB\u0424\u0430\u043A\u0442 + \u041F\u043B\u0430\u043D\xBB \u0437\u0434\u0435\u0441\u044C \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u044E\u0442 \u0440\u0430\u0441\u0447\u0451\u0442\u043D\u044B\u0439 \u043F\u0440\u043E\u0433\u043D\u043E\u0437, \u043F\u043E\u044D\u0442\u043E\u043C\u0443 \u043E\u043D\u0438 \u043C\u043E\u0433\u0443\u0442 \u043D\u0435 \u0441\u043E\u0432\u043F\u0430\u0434\u0430\u0442\u044C \u0441 \u0441\u0443\u043C\u043C\u043E\u0439 \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438.",
  "a thick red border means it is higher than income's Fact + Plan": "\u0442\u043E\u043B\u0441\u0442\u0430\u044F \u043A\u0440\u0430\u0441\u043D\u0430\u044F \u0440\u0430\u043C\u043A\u0430 \u043E\u0437\u043D\u0430\u0447\u0430\u0435\u0442, \u0447\u0442\u043E \u043E\u043D\u043E \u0431\u043E\u043B\u044C\u0448\u0435, \u0447\u0435\u043C \xAB\u0424\u0430\u043A\u0442 + \u041F\u043B\u0430\u043D\xBB \u043F\u043E \u0434\u043E\u0445\u043E\u0434\u0430\u043C",
  "is money out (expenses, which are negative), dark is money in. The grey band is the current {noun}. Hover a column for the exact amount.": "- \u044D\u0442\u043E \u0434\u0435\u043D\u044C\u0433\u0438, \u0443\u0448\u0435\u0434\u0448\u0438\u0435 (\u0440\u0430\u0441\u0445\u043E\u0434\u044B, \u043E\u043D\u0438 \u043E\u0442\u0440\u0438\u0446\u0430\u0442\u0435\u043B\u044C\u043D\u044B\u0435), \u0442\u0451\u043C\u043D\u044B\u0435 - \u0434\u0435\u043D\u044C\u0433\u0438, \u043F\u0440\u0438\u0448\u0435\u0434\u0448\u0438\u0435. \u0421\u0435\u0440\u0430\u044F \u043F\u043E\u043B\u043E\u0441\u0430 - \u0442\u0435\u043A\u0443\u0449\u0438\u0439 \u043F\u0435\u0440\u0438\u043E\u0434 ({noun}). \u041D\u0430\u0432\u0435\u0434\u0438\u0442\u0435 \u043A\u0443\u0440\u0441\u043E\u0440 \u043D\u0430 \u0441\u0442\u043E\u043B\u0431\u0435\u0446, \u0447\u0442\u043E\u0431\u044B \u0443\u0432\u0438\u0434\u0435\u0442\u044C \u0442\u043E\u0447\u043D\u0443\u044E \u0441\u0443\u043C\u043C\u0443.",
  "is the month's forecast minus fact": "- \u044D\u0442\u043E \u043F\u0440\u043E\u0433\u043D\u043E\u0437 \u043C\u0435\u0441\u044F\u0446\u0430 \u043C\u0438\u043D\u0443\u0441 \u0444\u0430\u043A\u0442",
  "is what was added or imported": "- \u044D\u0442\u043E \u0442\u043E, \u0447\u0442\u043E \u0431\u044B\u043B\u043E \u0434\u043E\u0431\u0430\u0432\u043B\u0435\u043D\u043E \u0438\u043B\u0438 \u0438\u043C\u043F\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u043E",
  "marks an adjusted one; clear it to go back to the calculated forecast).": "\u043E\u0442\u043C\u0435\u0447\u0430\u0435\u0442 \u0438\u0437\u043C\u0435\u043D\u0451\u043D\u043D\u043E\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435; \u043E\u0447\u0438\u0441\u0442\u0438\u0442\u0435 \u043F\u043E\u043B\u0435, \u0447\u0442\u043E\u0431\u044B \u0432\u0435\u0440\u043D\u0443\u0442\u044C\u0441\u044F \u043A \u0440\u0430\u0441\u0447\u0451\u0442\u043D\u043E\u043C\u0443 \u043F\u0440\u043E\u0433\u043D\u043E\u0437\u0443).",
  "means fact is already greater than the forecast. The row under Total adds the fact and plan totals": "\u043E\u0437\u043D\u0430\u0447\u0430\u0435\u0442, \u0447\u0442\u043E \u0444\u0430\u043A\u0442 \u0443\u0436\u0435 \u0431\u043E\u043B\u044C\u0448\u0435 \u043F\u0440\u043E\u0433\u043D\u043E\u0437\u0430. \u0421\u0442\u0440\u043E\u043A\u0430 \u043F\u043E\u0434 \xAB\u0418\u0442\u043E\u0433\u043E\xBB \u0441\u043A\u043B\u0430\u0434\u044B\u0432\u0430\u0435\u0442 \u0438\u0442\u043E\u0433\u0438 \u0444\u0430\u043A\u0442\u0430 \u0438 \u043F\u043B\u0430\u043D\u0430",
  "The current month is split:": "\u0422\u0435\u043A\u0443\u0449\u0438\u0439 \u043C\u0435\u0441\u044F\u0446 \u0440\u0430\u0437\u0434\u0435\u043B\u0451\u043D:",
  "the Earnings - Income (Net) table (paydays from each starting date)": "\u0417\u0430\u0440\u0430\u0431\u043E\u0442\u043E\u043A - \u0414\u043E\u0445\u043E\u0434 (\u0447\u0438\u0441\u0442\u044B\u0439) (\u0434\u043D\u0438 \u0432\u044B\u043F\u043B\u0430\u0442 \u043E\u0442 \u043A\u0430\u0436\u0434\u043E\u0439 \u0434\u0430\u0442\u044B \u043D\u0430\u0447\u0430\u043B\u0430)",
  "{n} income source(s) have no start date, so they are not in the forecast.": "\u0423 \u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A\u043E\u0432 \u0434\u043E\u0445\u043E\u0434\u0430 \u0431\u0435\u0437 \u0434\u0430\u0442\u044B \u043D\u0430\u0447\u0430\u043B\u0430 ({n}) \u043D\u0435\u0442 \u043F\u0440\u043E\u0433\u043D\u043E\u0437\u0430: \u043E\u043D\u0438 \u0432 \u043D\u0435\u0433\u043E \u043D\u0435 \u0432\u0445\u043E\u0434\u044F\u0442.",
  "{n} {noun} in the chosen period, net {net}.": "\u0412 \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u043E\u043C \u043F\u0435\u0440\u0438\u043E\u0434\u0435: {n} {noun}, \u0438\u0442\u043E\u0433\u043E {net}.",
  "{name}: {total} in total over {n} {nouns} (average {avg} per {noun}). Largest: {largest} in {largestMonth}. Real transactions only. Columns show the size of the amount:": "{name}: \u0432\u0441\u0435\u0433\u043E {total} \u0437\u0430 {n} {nouns} (\u0432 \u0441\u0440\u0435\u0434\u043D\u0435\u043C {avg} \u0437\u0430 \u043F\u0435\u0440\u0438\u043E\u0434, {noun}). \u041D\u0430\u0438\u0431\u043E\u043B\u044C\u0448\u0430\u044F: {largest} ({largestMonth}). \u0422\u043E\u043B\u044C\u043A\u043E \u0440\u0435\u0430\u043B\u044C\u043D\u044B\u0435 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438. \u0421\u0442\u043E\u043B\u0431\u0446\u044B \u043F\u043E\u043A\u0430\u0437\u044B\u0432\u0430\u044E\u0442 \u0432\u0435\u043B\u0438\u0447\u0438\u043D\u0443 \u0441\u0443\u043C\u043C\u044B:",
  "Click to open": "\u041D\u0430\u0436\u043C\u0438\u0442\u0435, \u0447\u0442\u043E\u0431\u044B \u043E\u0442\u043A\u0440\u044B\u0442\u044C",
  "Click a category to add, rename or delete its subcategories. Use Rename to rename the category (Enter saves, Esc cancels). Deleting a category keeps its items and makes them Uncategorized.": "\u041D\u0430\u0436\u043C\u0438\u0442\u0435 \u043D\u0430 \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044E, \u0447\u0442\u043E\u0431\u044B \u0434\u043E\u0431\u0430\u0432\u0438\u0442\u044C, \u043F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u043E\u0432\u0430\u0442\u044C \u0438\u043B\u0438 \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u0435\u0451 \u043F\u043E\u0434\u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438. \u041A\u043D\u043E\u043F\u043A\u0430 \xAB\u041F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u043E\u0432\u0430\u0442\u044C\xBB \u043F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u043E\u0432\u044B\u0432\u0430\u0435\u0442 \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044E (Enter \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u0435\u0442, Esc \u043E\u0442\u043C\u0435\u043D\u044F\u0435\u0442). \u041F\u0440\u0438 \u0443\u0434\u0430\u043B\u0435\u043D\u0438\u0438 \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438 \u0435\u0451 \u0437\u0430\u043F\u0438\u0441\u0438 \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u044E\u0442\u0441\u044F \u0438 \u0441\u0442\u0430\u043D\u043E\u0432\u044F\u0442\u0441\u044F \xAB\u0411\u0435\u0437 \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438\xBB.",
  "Click an account to change its name, type, initial balance or statement day. Enter saves, Esc cancels. An account that transactions, monthly payments or income use cannot be deleted. Use Account types to add, rename or delete the types.": "\u041D\u0430\u0436\u043C\u0438\u0442\u0435 \u043D\u0430 \u0441\u0447\u0451\u0442, \u0447\u0442\u043E\u0431\u044B \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0435\u0433\u043E \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435, \u0442\u0438\u043F, \u043D\u0430\u0447\u0430\u043B\u044C\u043D\u044B\u0439 \u0431\u0430\u043B\u0430\u043D\u0441 \u0438\u043B\u0438 \u0434\u0435\u043D\u044C \u0432\u044B\u043F\u0438\u0441\u043A\u0438. Enter \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u0435\u0442, Esc \u043E\u0442\u043C\u0435\u043D\u044F\u0435\u0442. \u0421\u0447\u0451\u0442, \u043A\u043E\u0442\u043E\u0440\u044B\u0439 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u044E\u0442 \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0438, \u0435\u0436\u0435\u043C\u0435\u0441\u044F\u0447\u043D\u044B\u0435 \u043F\u043B\u0430\u0442\u0435\u0436\u0438 \u0438\u043B\u0438 \u0434\u043E\u0445\u043E\u0434\u044B, \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u043D\u0435\u043B\u044C\u0437\u044F. \u0422\u0438\u043F\u044B \u0434\u043E\u0431\u0430\u0432\u043B\u044F\u044E\u0442\u0441\u044F, \u043F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u043E\u0432\u044B\u0432\u0430\u044E\u0442\u0441\u044F \u0438 \u0443\u0434\u0430\u043B\u044F\u044E\u0442\u0441\u044F \u0447\u0435\u0440\u0435\u0437 \xAB\u0422\u0438\u043F\u044B \u0441\u0447\u0435\u0442\u043E\u0432\xBB.",
  "Failed to load the category list.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C \u0441\u043F\u0438\u0441\u043E\u043A \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0439.",
  "Failed to load the bank account list.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C \u0441\u043F\u0438\u0441\u043E\u043A \u0431\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0445 \u0441\u0447\u0435\u0442\u043E\u0432.",
  "That category already exists.": "\u0422\u0430\u043A\u0430\u044F \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F \u0443\u0436\u0435 \u0435\u0441\u0442\u044C.",
  "That bank account already exists.": "\u0422\u0430\u043A\u043E\u0439 \u0431\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0439 \u0441\u0447\u0451\u0442 \u0443\u0436\u0435 \u0435\u0441\u0442\u044C.",
  "Enter a category name.": "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438.",
  "Enter a bank account name.": "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0431\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u043E\u0433\u043E \u0441\u0447\u0451\u0442\u0430.",
  "Could not add the category.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0434\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044E.",
  "Could not add the bank account.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0434\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0431\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0439 \u0441\u0447\u0451\u0442.",
  "Could not rename the category.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u043E\u0432\u0430\u0442\u044C \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044E.",
  "Could not rename the bank account.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0431\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0439 \u0441\u0447\u0451\u0442.",
  "Could not delete the category.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044E.",
  "Could not delete the bank account.": "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u0431\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0439 \u0441\u0447\u0451\u0442.",
  'Delete the category "{name}"?': "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044E \xAB{name}\xBB?",
  'Delete the bank account "{name}"?': "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0431\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0439 \u0441\u0447\u0451\u0442 \xAB{name}\xBB?",
  "New category name": "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043D\u043E\u0432\u043E\u0439 \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438",
  "New bank account name": "\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043D\u043E\u0432\u043E\u0433\u043E \u0431\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u043E\u0433\u043E \u0441\u0447\u0451\u0442\u0430",
  "New category": "\u041D\u043E\u0432\u0430\u044F \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F",
  "New bank account": "\u041D\u043E\u0432\u044B\u0439 \u0431\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0439 \u0441\u0447\u0451\u0442",
  "No categorys yet.": "\u041A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0439 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442.",
  "No bank accounts yet.": "\u0411\u0430\u043D\u043A\u043E\u0432\u0441\u043A\u0438\u0445 \u0441\u0447\u0435\u0442\u043E\u0432 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442."
};

// src/client/ru.ts
var RU = { ...addsections, ...analysis, ...estimates, ...futurestart, ...labels, ...loans, ...messages, ...monthlynet, ...signup, ...tabs, ...texts };

// src/client/i18n.ts
var KEY = "budget-lang";
function loadLang() {
  try {
    const asked = new URLSearchParams(window.location.search).get("lang");
    if (asked === "ru" || asked === "en") {
      localStorage.setItem(KEY, asked);
      return asked;
    }
    const v = localStorage.getItem(KEY);
    return v === "ru" || v === "en" ? v : "en";
  } catch {
    return "en";
  }
}
__name(loadLang, "loadLang");
var lang = loadLang();
if (typeof document !== "undefined") document.documentElement.lang = lang;

// src/client/updates.ts
var UPDATE_MANIFEST_URL = "https://raw.githubusercontent.com/Paul-Kazarin/household_budget/main/releases/latest.json";
var parts = /* @__PURE__ */ __name((v) => {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}, "parts");
function isNewer(a, b) {
  const x = parts(a);
  const y = parts(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}
__name(isNewer, "isNewer");
var fromBase64 = /* @__PURE__ */ __name((b64) => {
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}, "fromBase64");
async function verifyManifest(m, key = RELEASE_PUBLIC_KEY) {
  try {
    const publicKey = await crypto.subtle.importKey("jwk", key, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    return await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      publicKey,
      fromBase64(m.signature),
      new TextEncoder().encode(m.payload)
    );
  } catch {
    return false;
  }
}
__name(verifyManifest, "verifyManifest");
function parseRelease(payload) {
  try {
    const p = JSON.parse(payload);
    if (typeof p.version !== "string" || !parts(p.version)) return null;
    const notes = Array.isArray(p.notes) ? p.notes.filter((n) => typeof n === "string") : [];
    return { version: p.version, published: typeof p.published === "string" ? p.published : "", notes };
  } catch {
    return null;
  }
}
__name(parseRelease, "parseRelease");
var SAFE_PATH = /^(?!.*\.\.)[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*$/;
function parseBundle(payload) {
  try {
    const p = JSON.parse(payload);
    if (typeof p.version !== "string" || !parts(p.version)) return null;
    if (typeof p.base !== "string" || !/^https:\/\/raw\.githubusercontent\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/releases\/[0-9.]+$/.test(p.base)) return null;
    if (typeof p.mainModule !== "string" || !SAFE_PATH.test(p.mainModule)) return null;
    if (typeof p.compatibilityDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(p.compatibilityDate)) return null;
    if (!Array.isArray(p.files) || p.files.length === 0) return null;
    const files = [];
    for (const f of p.files) {
      if (typeof f?.path !== "string" || !SAFE_PATH.test(f.path)) return null;
      if (typeof f.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(f.sha256)) return null;
      if (!Number.isInteger(f.size) || f.size < 0) return null;
      files.push({ path: f.path, sha256: f.sha256, size: f.size });
    }
    if (new Set(files.map((f) => f.path)).size !== files.length) return null;
    if (!files.some((f) => f.path === p.mainModule)) return null;
    return { version: p.version, base: p.base, files, mainModule: p.mainModule, compatibilityDate: p.compatibilityDate };
  } catch {
    return null;
  }
}
__name(parseBundle, "parseBundle");

// src/worker/update.ts
var INSTALLED_VERSION = package_default.version;
var updatesEnabled = /* @__PURE__ */ __name((env) => Boolean(env.CF_API_TOKEN && env.CF_ACCOUNT_ID && env.CF_SCRIPT_NAME && env.CF_DATABASE_ID && env.UPDATE_ADMIN_EMAIL), "updatesEnabled");
var UpdateError = class extends Error {
  constructor(message2, migrated = []) {
    super(message2);
    this.migrated = migrated;
  }
  migrated;
  static {
    __name(this, "UpdateError");
  }
};
var hex = /* @__PURE__ */ __name((buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join(""), "hex");
var sha256Hex = /* @__PURE__ */ __name(async (data) => hex(await crypto.subtle.digest("SHA-256", data)), "sha256Hex");
var toBase64 = /* @__PURE__ */ __name((bytes) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
}, "toBase64");
function splitSql(sql) {
  const out = [];
  let cur = "";
  let i = 0;
  while (i < sql.length) {
    const c = sql[i];
    if (c === "-" && sql[i + 1] === "-") {
      while (i < sql.length && sql[i] !== "\n") i++;
    } else if (c === "/" && sql[i + 1] === "*") {
      const end = sql.indexOf("*/", i + 2);
      i = end < 0 ? sql.length : end + 2;
    } else if (c === "'" || c === '"' || c === "`") {
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === c && sql[j + 1] === c) j += 2;
        else if (sql[j] === c) break;
        else j++;
      }
      cur += sql.slice(i, j + 1);
      i = j + 1;
    } else if (c === ";") {
      if (cur.trim()) out.push(cur.trim());
      cur = "";
      i++;
    } else {
      cur += c;
      i++;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  if (out.some((s) => /^\s*CREATE\s+(TEMP(ORARY)?\s+)?TRIGGER\b/i.test(s))) throw new Error("Triggers are not supported in migrations");
  return out;
}
__name(splitSql, "splitSql");
async function appliedMigrations(db) {
  await db.prepare("CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
  const { results } = await db.prepare("SELECT name FROM d1_migrations").all();
  return new Set(results.map((r) => r.name));
}
__name(appliedMigrations, "appliedMigrations");
async function applyMigrations(db, migrations) {
  const done = [];
  for (const m of [...migrations].sort((a, b) => a.name.localeCompare(b.name))) {
    const statements = splitSql(m.sql).map((s) => db.prepare(s));
    try {
      await db.batch([db.prepare("PRAGMA defer_foreign_keys = true"), ...statements, db.prepare("INSERT INTO d1_migrations (name) VALUES (?)").bind(m.name)]);
    } catch (e) {
      throw new UpdateError(`Database change ${m.name} failed: ${e.message}. Nothing from it was kept.`, done);
    }
    done.push(m.name);
  }
  return done;
}
__name(applyMigrations, "applyMigrations");
var MIME = {
  html: "text/html",
  js: "application/javascript",
  mjs: "application/javascript",
  css: "text/css",
  json: "application/json",
  svg: "image/svg+xml",
  png: "image/png",
  ico: "image/x-icon",
  txt: "text/plain",
  map: "application/json"
};
var extOf = /* @__PURE__ */ __name((path) => path.slice(path.lastIndexOf(".") + 1).toLowerCase(), "extOf");
var assetHash = /* @__PURE__ */ __name(async (bytes, path) => (await sha256Hex(new TextEncoder().encode(toBase64(bytes) + extOf(path)))).slice(0, 32), "assetHash");
function apiFor(env) {
  const base = env.CF_API_BASE ?? "https://api.cloudflare.com/client/v4";
  return async (method, path, body, headers = {}) => {
    const res = await fetch(base + path, { method, body, headers: { Authorization: `Bearer ${env.CF_API_TOKEN}`, ...headers } });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      throw new UpdateError(`Cloudflare refused the update (${path.split("/").slice(-1)[0]}): ${json?.errors?.map((e) => e.message).join("; ") || `HTTP ${res.status}`}`);
    }
    return { result: json.result };
  };
}
__name(apiFor, "apiFor");
var RAW_ORIGIN = "https://raw.githubusercontent.com";
async function download(env, url) {
  const res = await fetch(env.UPDATE_RAW_ORIGIN ? env.UPDATE_RAW_ORIGIN + url.slice(RAW_ORIGIN.length) : url);
  if (!res.ok) throw new UpdateError(`Could not download part of the update (${res.status}).`);
  return new Uint8Array(await res.arrayBuffer());
}
__name(download, "download");
async function fetchLatest(env) {
  let manifest;
  try {
    const res = await fetch(`${env.UPDATE_MANIFEST_URL ?? UPDATE_MANIFEST_URL}?t=${Date.now()}`);
    if (!res.ok) throw new Error(String(res.status));
    manifest = await res.json();
  } catch {
    throw new UpdateError("Could not reach the update server. Try again later.");
  }
  if (typeof manifest?.payload !== "string" || typeof manifest?.signature !== "string" || !await verifyManifest(manifest)) {
    throw new UpdateError("The update information could not be verified, so nothing was installed.");
  }
  const release = parseRelease(manifest.payload);
  const bundle = parseBundle(manifest.payload);
  if (!release || !bundle) throw new UpdateError("This release cannot be installed from the page. Ask the person who set the app up.");
  return { bundle, notes: release.notes };
}
__name(fetchLatest, "fetchLatest");
async function publish(env, bundle, files) {
  const api = apiFor(env);
  const account = `/accounts/${env.CF_ACCOUNT_ID}`;
  const script = `${account}/workers/scripts/${env.CF_SCRIPT_NAME}`;
  const assets = bundle.files.filter((f) => f.path.startsWith("assets/"));
  const manifest = {};
  const byHash = /* @__PURE__ */ new Map();
  for (const f of assets) {
    const bytes = files.get(f.path);
    const hash = await assetHash(bytes, f.path);
    manifest["/" + f.path.slice("assets/".length)] = { hash, size: bytes.length };
    byHash.set(hash, { path: f.path, bytes });
  }
  const session = (await api("POST", `${script}/assets-upload-session`, JSON.stringify({ manifest }), { "Content-Type": "application/json" })).result;
  let completion = session.jwt;
  for (const bucket of session.buckets ?? []) {
    const form2 = new FormData();
    for (const hash of bucket) {
      const f = byHash.get(hash);
      if (!f) throw new UpdateError("Cloudflare asked for a file that is not part of this release.");
      form2.append(hash, new Blob([toBase64(f.bytes)], { type: MIME[extOf(f.path)] ?? "application/octet-stream" }), hash);
    }
    const res = await fetch(`${env.CF_API_BASE ?? "https://api.cloudflare.com/client/v4"}${account}/workers/assets/upload?base64=true`, {
      method: "POST",
      headers: { Authorization: `Bearer ${session.jwt}` },
      body: form2
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) throw new UpdateError(`Cloudflare refused an uploaded file: ${json?.errors?.map((e) => e.message).join("; ") || `HTTP ${res.status}`}`);
    if (json.result?.jwt) completion = json.result.jwt;
  }
  const plain = {
    ACCESS_TEAM_DOMAIN: env.ACCESS_TEAM_DOMAIN,
    ACCESS_AUD: env.ACCESS_AUD,
    SUSPICIOUS_EMAIL_TO: env.SUSPICIOUS_EMAIL_TO,
    CF_ACCOUNT_ID: env.CF_ACCOUNT_ID,
    CF_SCRIPT_NAME: env.CF_SCRIPT_NAME,
    CF_DATABASE_ID: env.CF_DATABASE_ID,
    UPDATE_ADMIN_EMAIL: env.UPDATE_ADMIN_EMAIL
  };
  const metadata = {
    main_module: bundle.mainModule,
    compatibility_date: bundle.compatibilityDate,
    assets: { jwt: completion, config: { not_found_handling: "single-page-application", run_worker_first: ["/api/*"] } },
    bindings: [
      { type: "d1", name: "DB", id: env.CF_DATABASE_ID },
      ...Object.entries(plain).map(([name, text2]) => ({ type: "plain_text", name, text: text2 ?? "" }))
    ],
    keep_bindings: ["secret_text"]
  };
  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
  form.append(bundle.mainModule, new Blob([files.get(bundle.mainModule).slice().buffer], { type: "application/javascript+module" }), bundle.mainModule);
  await api("PUT", script, form);
  await api("POST", `${script}/subdomain`, JSON.stringify({ enabled: true, previews_enabled: false }), { "Content-Type": "application/json" }).catch(() => void 0);
}
__name(publish, "publish");
async function runUpdate(env) {
  if (!updatesEnabled(env)) throw new UpdateError("Updating from the page is not switched on for this copy.");
  const { bundle } = await fetchLatest(env);
  if (!isNewer(bundle.version, INSTALLED_VERSION)) throw new UpdateError(`You already have the newest version (${INSTALLED_VERSION}).`);
  const applied = await appliedMigrations(env.DB);
  const wanted = bundle.files.filter((f) => !f.path.startsWith("migrations/") || !applied.has(f.path.slice("migrations/".length)));
  const files = /* @__PURE__ */ new Map();
  for (const f of wanted) {
    const bytes = await download(env, `${bundle.base}/${f.path}`);
    if (bytes.length !== f.size || await sha256Hex(bytes) !== f.sha256) {
      throw new UpdateError(`A downloaded file does not match the signed list (${f.path}), so nothing was installed.`);
    }
    files.set(f.path, bytes);
  }
  const pending = wanted.filter((f) => f.path.startsWith("migrations/") && f.path.endsWith(".sql")).map((f) => ({ name: f.path.slice("migrations/".length), sql: new TextDecoder().decode(files.get(f.path)) }));
  for (const m of pending) splitSql(m.sql);
  const restorePoint = (/* @__PURE__ */ new Date()).toISOString();
  const migrations = await applyMigrations(env.DB, pending);
  try {
    await publish(env, bundle, files);
  } catch (e) {
    const err = e;
    throw new UpdateError(
      `${err.message}${migrations.length ? ` The database was already changed (${migrations.join(", ")}); the old version keeps working with it.` : ""}`,
      migrations
    );
  }
  return { from: INSTALLED_VERSION, to: bundle.version, migrations, restorePoint };
}
__name(runUpdate, "runUpdate");

// src/worker/index.ts
var app = new Hono3();
var jwksCache2 = /* @__PURE__ */ new Map();
var userIds = /* @__PURE__ */ new Map();
var DEFAULT_ACCOUNT_TYPES = ["Debit", "Credit"];
var DEFAULT_CATEGORIES = [
  "Groceries",
  "Dining",
  "Shopping",
  "Transport",
  "Health",
  "Entertainment",
  "Bills",
  "Income",
  "Transfer",
  "Other"
];
var SignupsFull = class extends Error {
  static {
    __name(this, "SignupsFull");
  }
};
var DEFAULT_MAX_USERS = 200;
async function userIdFor(db, email, maxUsers = DEFAULT_MAX_USERS) {
  const key = email.toLowerCase();
  const known = userIds.get(key);
  if (known !== void 0) return known;
  const existing = await db.prepare("SELECT id FROM users WHERE email = ?").bind(key).first();
  let id = existing?.id;
  if (id === void 0) {
    const { n } = await db.prepare("SELECT COUNT(*) AS n FROM users").first();
    if (n >= maxUsers) throw new SignupsFull();
    const created = await db.prepare("INSERT INTO users (email) VALUES (?) ON CONFLICT(email) DO NOTHING RETURNING id").bind(key).first();
    id = created?.id ?? (await db.prepare("SELECT id FROM users WHERE email = ?").bind(key).first()).id;
    await db.batch([
      ...DEFAULT_CATEGORIES.map(
        (name) => db.prepare("INSERT OR IGNORE INTO categories (user_id, name) VALUES (?, ?)").bind(id, name)
      ),
      ...DEFAULT_ACCOUNT_TYPES.map(
        (name) => db.prepare("INSERT OR IGNORE INTO account_types (user_id, name) VALUES (?, ?)").bind(id, name)
      )
    ]);
  }
  userIds.set(key, id);
  return id;
}
__name(userIdFor, "userIdFor");
var validEmail = /* @__PURE__ */ __name((v) => typeof v === "string" && v.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(v), "validEmail");
var maxUsersOf = /* @__PURE__ */ __name((env) => {
  const n = Number(env.MAX_USERS);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_MAX_USERS;
}, "maxUsersOf");
app.onError((err, c) => {
  if (err instanceof SignupsFull) return c.json({ error: "Sign-ups are full right now" }, 503);
  console.error(err);
  return c.json({ error: "Internal error" }, 500);
});
app.use("/api/*", async (c, next) => {
  if (c.env.DISABLE_AUTH === "true") {
    const email2 = c.req.header("X-Dev-User") ?? c.env.DEV_USER_EMAIL ?? "dev@example.com";
    if (!validEmail(email2)) return c.json({ error: "Unauthorized" }, 401);
    c.set("userEmail", email2.toLowerCase());
    c.set("userId", await userIdFor(c.env.DB, email2, maxUsersOf(c.env)));
    return next();
  }
  const team = c.env.ACCESS_TEAM_DOMAIN;
  const aud = c.env.ACCESS_AUD;
  if (!team || !aud) return c.json({ error: "Auth not configured" }, 500);
  const token = c.req.header("Cf-Access-Jwt-Assertion");
  if (!token) return c.json({ error: "Unauthorized" }, 401);
  let jwks = jwksCache2.get(team);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(`https://${team}/cdn-cgi/access/certs`));
    jwksCache2.set(team, jwks);
  }
  let email;
  try {
    const { payload } = await jwtVerify(token, jwks, { issuer: `https://${team}`, audience: aud });
    email = payload.email;
  } catch {
    return c.json({ error: "Unauthorized" }, 401);
  }
  if (!validEmail(email)) return c.json({ error: "Unauthorized" }, 401);
  c.set("userEmail", email.toLowerCase());
  c.set("userId", await userIdFor(c.env.DB, email, maxUsersOf(c.env)));
  return next();
});
var isDate = /* @__PURE__ */ __name((v) => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = /* @__PURE__ */ new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}, "isDate");
app.get("/api/health", (c) => c.json({ ok: true }));
app.get("/api/me", (c) => c.json({ email: c.get("userEmail") }));
var isUpdateAdmin = /* @__PURE__ */ __name((c) => updatesEnabled(c.env) && c.get("userEmail").toLowerCase() === (c.env.UPDATE_ADMIN_EMAIL ?? "").toLowerCase(), "isUpdateAdmin");
app.get("/api/update/status", (c) => c.json({ version: INSTALLED_VERSION, canUpdate: isUpdateAdmin(c), enabled: updatesEnabled(c.env) }));
app.post("/api/update", async (c) => {
  if (!isUpdateAdmin(c)) return c.json({ error: "Only the person who set this copy up can update it." }, 403);
  if (c.req.header("X-Update-Confirm") !== "1") return c.json({ error: "Missing confirmation." }, 400);
  try {
    return c.json(await runUpdate(c.env));
  } catch (e) {
    if (e instanceof UpdateError) return c.json({ error: e.message, migrated: e.migrated }, 502);
    console.error("update failed", e);
    return c.json({ error: "The update failed unexpectedly. Nothing else was changed." }, 500);
  }
});
var RESERVED_CATEGORY = "uncategorized";
app.get("/api/categories", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT c.id, c.name,
            (SELECT COUNT(*) FROM transactions t WHERE t.category_id = c.id)
          + (SELECT COUNT(*) FROM monthly_payments p WHERE p.category_id = c.id)
          + (SELECT COUNT(*) FROM income_sources s WHERE s.category_id = c.id) AS uses,
            (SELECT COUNT(*) FROM subcategories sc WHERE sc.category_id = c.id) AS subcategories
     FROM categories c WHERE c.user_id = ? ORDER BY c.name`
  ).bind(c.get("userId")).all();
  return c.json(results);
});
app.post("/api/categories", async (c) => {
  const body = await c.req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 100) return c.json({ error: "Invalid name" }, 400);
  if (name.toLowerCase() === RESERVED_CATEGORY) return c.json({ error: "That name is reserved" }, 400);
  try {
    const row = await c.env.DB.prepare(
      "INSERT INTO categories (user_id, name) VALUES (?, ?) RETURNING id, name"
    ).bind(c.get("userId"), name).first();
    return c.json(row, 201);
  } catch {
    return c.json({ error: "Category already exists" }, 409);
  }
});
app.patch("/api/categories/:id", async (c) => {
  const body = await c.req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 100) return c.json({ error: "Invalid name" }, 400);
  if (name.toLowerCase() === RESERVED_CATEGORY) return c.json({ error: "That name is reserved" }, 400);
  try {
    const res = await c.env.DB.prepare("UPDATE categories SET name = ? WHERE id = ? AND user_id = ?").bind(name, Number(c.req.param("id")), c.get("userId")).run();
    if (!res.meta.changes) return c.json({ error: "Not found" }, 404);
    return c.body(null, 204);
  } catch {
    return c.json({ error: "Category already exists" }, 409);
  }
});
app.delete("/api/categories/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM categories WHERE id = ? AND user_id = ?").bind(Number(c.req.param("id")), c.get("userId")).run();
  return c.body(null, 204);
});
var subcategoryName = /* @__PURE__ */ __name((v) => typeof v === "string" && v.trim() && v.trim().length <= 100 ? v.trim() : null, "subcategoryName");
app.get("/api/categories/:id/subcategories", async (c) => {
  const categoryId = Number(c.req.param("id"));
  if (!Number.isInteger(categoryId) || !await categoryExists(c.env.DB, categoryId, c.get("userId"))) {
    return c.json({ error: "Not found" }, 404);
  }
  const { results } = await c.env.DB.prepare(
    "SELECT id, category_id, name FROM subcategories WHERE category_id = ? AND user_id = ? ORDER BY name"
  ).bind(categoryId, c.get("userId")).all();
  return c.json(results);
});
app.post("/api/categories/:id/subcategories", async (c) => {
  const categoryId = Number(c.req.param("id"));
  if (!Number.isInteger(categoryId) || !await categoryExists(c.env.DB, categoryId, c.get("userId"))) {
    return c.json({ error: "Not found" }, 404);
  }
  const body = await c.req.json().catch(() => null);
  const name = subcategoryName(body?.name);
  if (!name) return c.json({ error: "Invalid name" }, 400);
  try {
    const row = await c.env.DB.prepare(
      "INSERT INTO subcategories (user_id, category_id, name) VALUES (?, ?, ?) RETURNING id, category_id, name"
    ).bind(c.get("userId"), categoryId, name).first();
    return c.json(row, 201);
  } catch {
    return c.json({ error: "Subcategory already exists" }, 409);
  }
});
app.patch("/api/subcategories/:id", async (c) => {
  const body = await c.req.json().catch(() => null);
  const name = subcategoryName(body?.name);
  if (!name) return c.json({ error: "Invalid name" }, 400);
  try {
    const res = await c.env.DB.prepare("UPDATE subcategories SET name = ? WHERE id = ? AND user_id = ?").bind(name, Number(c.req.param("id")), c.get("userId")).run();
    if (!res.meta.changes) return c.json({ error: "Not found" }, 404);
    return c.body(null, 204);
  } catch {
    return c.json({ error: "Subcategory already exists" }, 409);
  }
});
app.delete("/api/subcategories/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM subcategories WHERE id = ? AND user_id = ?").bind(Number(c.req.param("id")), c.get("userId")).run();
  return c.body(null, 204);
});
var isMonth = /* @__PURE__ */ __name((v) => typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v), "isMonth");
var isKind = /* @__PURE__ */ __name((v) => v === "expense" || v === "income", "isKind");
app.get("/api/forecast-overrides", async (c) => {
  const month = c.req.query("month");
  if (!isMonth(month)) return c.json({ error: "Invalid month" }, 400);
  const { results } = await c.env.DB.prepare(
    `SELECT o.kind, o.category_id, c.name AS category, o.forecast_cents
     FROM forecast_overrides o LEFT JOIN categories c ON c.id = o.category_id
     WHERE o.user_id = ? AND o.month = ?
     ORDER BY o.kind, c.name`
  ).bind(c.get("userId"), month).all();
  return c.json(results);
});
app.put("/api/forecast-overrides", async (c) => {
  const b = await c.req.json().catch(() => null);
  if (!b || !isMonth(b.month) || !isKind(b.kind) || !(b.category_id === null || Number.isInteger(b.category_id)) || !Number.isSafeInteger(b.forecast_cents) || b.forecast_cents < 0) {
    return c.json({ error: "Invalid forecast" }, 400);
  }
  if (b.category_id !== null && !await categoryExists(c.env.DB, b.category_id, c.get("userId"))) {
    return c.json({ error: "Unknown category" }, 400);
  }
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM forecast_overrides WHERE user_id = ? AND month = ? AND kind = ? AND category_id IS ?").bind(c.get("userId"), b.month, b.kind, b.category_id),
    c.env.DB.prepare(
      "INSERT INTO forecast_overrides (user_id, month, kind, category_id, forecast_cents) VALUES (?, ?, ?, ?, ?)"
    ).bind(c.get("userId"), b.month, b.kind, b.category_id, b.forecast_cents)
  ]);
  return c.body(null, 204);
});
app.delete("/api/forecast-overrides", async (c) => {
  const month = c.req.query("month");
  const kind = c.req.query("kind");
  const raw2 = c.req.query("category_id");
  const categoryId = raw2 === void 0 || raw2 === "" ? null : Number(raw2);
  if (!isMonth(month) || !isKind(kind) || !(categoryId === null || Number.isInteger(categoryId))) {
    return c.json({ error: "Invalid forecast" }, 400);
  }
  await c.env.DB.prepare("DELETE FROM forecast_overrides WHERE user_id = ? AND month = ? AND kind = ? AND category_id IS ?").bind(c.get("userId"), month, kind, categoryId).run();
  return c.body(null, 204);
});
var typeName = /* @__PURE__ */ __name((v) => typeof v === "string" && v.trim() && v.trim().length <= 100 ? v.trim() : null, "typeName");
app.get("/api/account-types", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT t.id, t.name, (SELECT COUNT(*) FROM bank_accounts a WHERE a.type_id = t.id) AS uses
     FROM account_types t WHERE t.user_id = ? ORDER BY t.name`
  ).bind(c.get("userId")).all();
  return c.json(results);
});
app.post("/api/account-types", async (c) => {
  const body = await c.req.json().catch(() => null);
  const name = typeName(body?.name);
  if (!name) return c.json({ error: "Invalid name" }, 400);
  try {
    const row = await c.env.DB.prepare("INSERT INTO account_types (user_id, name) VALUES (?, ?) RETURNING id, name").bind(c.get("userId"), name).first();
    return c.json(row, 201);
  } catch {
    return c.json({ error: "Account type already exists" }, 409);
  }
});
app.patch("/api/account-types/:id", async (c) => {
  const body = await c.req.json().catch(() => null);
  const name = typeName(body?.name);
  if (!name) return c.json({ error: "Invalid name" }, 400);
  try {
    const res = await c.env.DB.prepare("UPDATE account_types SET name = ? WHERE id = ? AND user_id = ?").bind(name, Number(c.req.param("id")), c.get("userId")).run();
    if (!res.meta.changes) return c.json({ error: "Not found" }, 404);
    return c.body(null, 204);
  } catch {
    return c.json({ error: "Account type already exists" }, 409);
  }
});
app.delete("/api/account-types/:id", async (c) => {
  const id = Number(c.req.param("id"));
  const used = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM bank_accounts WHERE type_id = ? AND user_id = ?").bind(id, c.get("userId")).first();
  if (used && used.n > 0) return c.json({ error: "Account type is in use", uses: used.n }, 409);
  await c.env.DB.prepare("DELETE FROM account_types WHERE id = ? AND user_id = ?").bind(id, c.get("userId")).run();
  return c.body(null, 204);
});
var accountTypeExists = /* @__PURE__ */ __name(async (db, userId, id) => await db.prepare("SELECT 1 FROM account_types WHERE id = ? AND user_id = ?").bind(id, userId).first() !== null, "accountTypeExists");
app.get("/api/accounts", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT a.id, a.name, a.type_id, ty.name AS type, a.initial_balance_cents, a.statement_day,
            (SELECT COUNT(*) FROM transactions t WHERE t.account_id = a.id)
          + (SELECT COUNT(*) FROM monthly_payments p WHERE p.account_id = a.id)
          + (SELECT COUNT(*) FROM income_sources s WHERE s.account_id = a.id) AS uses
     FROM bank_accounts a LEFT JOIN account_types ty ON ty.id = a.type_id
     WHERE a.user_id = ? ORDER BY a.name`
  ).bind(c.get("userId")).all();
  return c.json(results);
});
var isStatementDay = /* @__PURE__ */ __name((v) => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 31, "isStatementDay");
var isCents = /* @__PURE__ */ __name((v) => typeof v === "number" && Number.isSafeInteger(v), "isCents");
app.post("/api/accounts", async (c) => {
  const body = await c.req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 100) return c.json({ error: "Invalid name" }, 400);
  if (body.initial_balance_cents != null && !isCents(body.initial_balance_cents)) {
    return c.json({ error: "Invalid initial balance" }, 400);
  }
  if (body.statement_day != null && !isStatementDay(body.statement_day)) {
    return c.json({ error: "Invalid statement day (1 to 31)" }, 400);
  }
  let typeId;
  if (body.type_id != null) {
    if (!Number.isInteger(body.type_id) || !await accountTypeExists(c.env.DB, c.get("userId"), body.type_id)) {
      return c.json({ error: "Unknown account type" }, 400);
    }
    typeId = body.type_id;
  } else {
    const dflt = await c.env.DB.prepare(
      "SELECT id FROM account_types WHERE user_id = ? ORDER BY (lower(name) = 'debit') DESC, id LIMIT 1"
    ).bind(c.get("userId")).first();
    typeId = dflt?.id ?? null;
  }
  try {
    const row = await c.env.DB.prepare(
      `INSERT INTO bank_accounts (user_id, name, initial_balance_cents, type_id, statement_day) VALUES (?, ?, ?, ?, ?)
       RETURNING id, name, type_id, initial_balance_cents, statement_day`
    ).bind(c.get("userId"), name, body.initial_balance_cents ?? 0, typeId, body.statement_day ?? null).first();
    return c.json(row, 201);
  } catch {
    return c.json({ error: "Bank account already exists" }, 409);
  }
});
app.patch("/api/accounts/:id", async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== "object") return c.json({ error: "Invalid account" }, 400);
  const sets = [];
  const vals = [];
  if ("name" in body) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 100) return c.json({ error: "Invalid name" }, 400);
    sets.push("name = ?");
    vals.push(name);
  }
  if ("initial_balance_cents" in body) {
    if (!isCents(body.initial_balance_cents)) return c.json({ error: "Invalid initial balance" }, 400);
    sets.push("initial_balance_cents = ?");
    vals.push(body.initial_balance_cents);
  }
  if ("type_id" in body) {
    if (body.type_id !== null && (!Number.isInteger(body.type_id) || !await accountTypeExists(c.env.DB, c.get("userId"), body.type_id))) {
      return c.json({ error: "Unknown account type" }, 400);
    }
    sets.push("type_id = ?");
    vals.push(body.type_id);
  }
  if ("statement_day" in body) {
    if (body.statement_day !== null && !isStatementDay(body.statement_day)) {
      return c.json({ error: "Invalid statement day (1 to 31)" }, 400);
    }
    sets.push("statement_day = ?");
    vals.push(body.statement_day);
  }
  if (sets.length === 0) return c.json({ error: "Nothing to change" }, 400);
  try {
    const res = await c.env.DB.prepare(`UPDATE bank_accounts SET ${sets.join(", ")} WHERE id = ? AND user_id = ?`).bind(...vals, Number(c.req.param("id")), c.get("userId")).run();
    if (!res.meta.changes) return c.json({ error: "Not found" }, 404);
    return c.body(null, 204);
  } catch {
    return c.json({ error: "Bank account already exists" }, 409);
  }
});
app.delete("/api/accounts/:id", async (c) => {
  const id = Number(c.req.param("id"));
  const used = await c.env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM transactions WHERE account_id = ?1 AND user_id = ?2) AS transactions,
            (SELECT COUNT(*) FROM monthly_payments WHERE account_id = ?1 AND user_id = ?2) AS monthly_payments,
            (SELECT COUNT(*) FROM income_sources WHERE account_id = ?1 AND user_id = ?2) AS income_sources`
  ).bind(id, c.get("userId")).first();
  if (used && used.transactions + used.monthly_payments + used.income_sources > 0) {
    return c.json({ error: "Bank account is in use", uses: used }, 409);
  }
  await c.env.DB.prepare("DELETE FROM bank_accounts WHERE id = ? AND user_id = ?").bind(id, c.get("userId")).run();
  return c.body(null, 204);
});
app.get("/api/balances", async (c) => {
  const from = c.req.query("from") ?? null;
  const to = c.req.query("to") ?? null;
  if (from !== null && !isDate(from) || to !== null && !isDate(to)) {
    return c.json({ error: "Invalid date" }, 400);
  }
  const { results } = await c.env.DB.prepare(
    `SELECT a.id, a.name, ty.name AS type, a.initial_balance_cents, a.statement_day,
            COALESCE(SUM(t.amount_cents), 0) AS transactions_cents,
            a.initial_balance_cents + COALESCE(SUM(t.amount_cents), 0) AS balance_cents
     FROM bank_accounts a
       LEFT JOIN account_types ty ON ty.id = a.type_id
       LEFT JOIN transactions t
         ON t.account_id = a.id
        AND (?1 IS NULL OR t.date >= ?1)
        AND (?2 IS NULL OR t.date <= ?2)
     WHERE a.user_id = ?3
     GROUP BY a.id, a.name, ty.name, a.initial_balance_cents, a.statement_day
     ORDER BY a.name`
  ).bind(from, to, c.get("userId")).all();
  return c.json(results);
});
var accountExists = /* @__PURE__ */ __name(async (db, id, userId) => await db.prepare("SELECT 1 FROM bank_accounts WHERE id = ? AND user_id = ?").bind(id, userId).first() !== null, "accountExists");
var categoryExists = /* @__PURE__ */ __name(async (db, id, userId) => await db.prepare("SELECT 1 FROM categories WHERE id = ? AND user_id = ?").bind(id, userId).first() !== null, "categoryExists");
var subcategoryMatches = /* @__PURE__ */ __name(async (db, userId, id, categoryId) => await db.prepare("SELECT 1 FROM subcategories WHERE id = ? AND user_id = ? AND category_id = ?").bind(id, userId, categoryId).first() !== null, "subcategoryMatches");
async function newSubcategory(db, userId, id, categoryId) {
  if (id == null) return null;
  if (!Number.isInteger(id) || categoryId === null) return void 0;
  return await subcategoryMatches(db, userId, id, categoryId) ? id : void 0;
}
__name(newSubcategory, "newSubcategory");
async function updatedSubcategory(db, userId, table2, rowId, b) {
  const hasSub = "subcategory_id" in b;
  const hasCat = "category_id" in b;
  if (!hasSub && !hasCat) return { skip: true };
  const existing = await db.prepare(`SELECT category_id, subcategory_id FROM ${table2} WHERE id = ? AND user_id = ?`).bind(rowId, userId).first();
  if (!existing) return { skip: true };
  const category = hasCat ? b.category_id : existing.category_id;
  if (hasSub) {
    if (b.subcategory_id === null) return { value: null };
    if (!Number.isInteger(b.subcategory_id) || category === null) return { error: "Unknown subcategory" };
    return await subcategoryMatches(db, userId, b.subcategory_id, category) ? { value: b.subcategory_id } : { error: "Unknown subcategory" };
  }
  return category !== existing.category_id && existing.subcategory_id !== null ? { value: null } : { skip: true };
}
__name(updatedSubcategory, "updatedSubcategory");
app.get("/api/subcategories", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT id, category_id, name FROM subcategories WHERE user_id = ? ORDER BY name"
  ).bind(c.get("userId")).all();
  return c.json(results);
});
app.get("/api/transactions", async (c) => {
  const month = c.req.query("month") ?? null;
  const category = c.req.query("category") ?? null;
  const kind = c.req.query("kind") ?? null;
  if (kind !== null && kind !== "expense" && kind !== "income") {
    return c.json({ error: "Invalid kind" }, 400);
  }
  if (month !== null && !/^\d{4}-\d{2}$/.test(month)) {
    return c.json({ error: "Invalid month" }, 400);
  }
  const from = c.req.query("from") ?? null;
  const to = c.req.query("to") ?? null;
  if (from !== null && !isDate(from) || to !== null && !isDate(to)) {
    return c.json({ error: "Invalid date range" }, 400);
  }
  const accountRaw = c.req.query("account_id") ?? null;
  const accountFilter = accountRaw === null ? null : Number(accountRaw);
  if (accountFilter !== null && !Number.isInteger(accountFilter)) return c.json({ error: "Invalid account_id" }, 400);
  const withBalance = c.req.query("balance") === "1";
  if (withBalance && accountFilter === null) return c.json({ error: "balance needs account_id" }, 400);
  const limitRaw = c.req.query("limit") ?? null;
  const limit = limitRaw === null ? 500 : Number(limitRaw);
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) return c.json({ error: "Invalid limit" }, 400);
  const { results } = await c.env.DB.prepare(
    `SELECT t.id, t.date, t.amount_cents, t.description, t.category_id, t.suspicious,
            COALESCE(c.name, 'Uncategorized') AS category,
            t.subcategory_id, sc.name AS subcategory,
            t.account_id, a.name AS account
     FROM transactions t
       LEFT JOIN categories c ON c.id = t.category_id
       LEFT JOIN subcategories sc ON sc.id = t.subcategory_id
       LEFT JOIN bank_accounts a ON a.id = t.account_id
     WHERE (?1 IS NULL OR substr(t.date, 1, 7) = ?1)
       AND (?2 IS NULL OR COALESCE(c.name, 'Uncategorized') = ?2)
       AND (?3 IS NULL OR (${KIND_SQL}) = ?3)
       AND (?4 IS NULL OR t.date >= ?4)
       AND (?5 IS NULL OR t.date <= ?5)
       AND t.user_id = ?6
       AND (?7 IS NULL OR t.account_id = ?7)
     ORDER BY t.date DESC, t.id DESC LIMIT ?8`
  ).bind(month, category, kind, from, to, c.get("userId"), accountFilter, limit).all();
  if (!withBalance) return c.json(results);
  const acct = await c.env.DB.prepare("SELECT initial_balance_cents AS initial FROM bank_accounts WHERE id = ? AND user_id = ?").bind(accountFilter, c.get("userId")).first();
  if (!acct) return c.json(results.map((r) => ({ ...r, balance_cents: null })));
  const all = (await c.env.DB.prepare("SELECT id, amount_cents FROM transactions WHERE account_id = ? AND user_id = ? ORDER BY date, id").bind(accountFilter, c.get("userId")).all()).results;
  const after = /* @__PURE__ */ new Map();
  let run = acct.initial;
  for (const t2 of all) after.set(t2.id, run += t2.amount_cents);
  return c.json(results.map((r) => ({ ...r, balance_cents: after.get(r.id) ?? null })));
});
app.post("/api/transactions", async (c) => {
  const b = await c.req.json().catch(() => null);
  if (!b || !isDate(b.date) || !Number.isInteger(b.amount_cents) || !Number.isInteger(b.account_id) || b.description != null && typeof b.description !== "string" || b.category_id != null && !Number.isInteger(b.category_id) || b.subcategory_id != null && !Number.isInteger(b.subcategory_id)) {
    return c.json({ error: "Invalid transaction" }, 400);
  }
  if (!await accountExists(c.env.DB, b.account_id, c.get("userId"))) {
    return c.json({ error: "Unknown account" }, 400);
  }
  if (b.category_id != null) {
    const exists = await c.env.DB.prepare("SELECT 1 FROM categories WHERE id = ? AND user_id = ?").bind(b.category_id, c.get("userId")).first();
    if (!exists) return c.json({ error: "Unknown category" }, 400);
  }
  const subcategoryId = await newSubcategory(c.env.DB, c.get("userId"), b.subcategory_id, b.category_id ?? null);
  if (subcategoryId === void 0) return c.json({ error: "Unknown subcategory" }, 400);
  const row = await c.env.DB.prepare(
    `INSERT INTO transactions (user_id, date, amount_cents, description, category_id, account_id, subcategory_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     RETURNING id, date, amount_cents, description, category_id, subcategory_id, account_id`
  ).bind(
    c.get("userId"),
    b.date,
    b.amount_cents,
    (b.description ?? "").trim().slice(0, 500),
    b.category_id ?? null,
    b.account_id,
    subcategoryId
  ).first();
  return c.json(row, 201);
});
app.get("/api/category-flow", async (c) => {
  const userId = c.get("userId");
  const categoryId = Number(c.req.query("category_id"));
  const subRaw = c.req.query("subcategory_id") ?? null;
  const subcategoryId = subRaw === null ? null : Number(subRaw);
  const period = c.req.query("period") ?? "month";
  const from = c.req.query("from") ?? null;
  const to = c.req.query("to") ?? null;
  if (!Number.isInteger(categoryId) || subcategoryId !== null && !Number.isInteger(subcategoryId)) {
    return c.json({ error: "Invalid category" }, 400);
  }
  if (period !== "month" && period !== "day") return c.json({ error: "Invalid period" }, 400);
  if (from !== null && !isDate(from) || to !== null && !isDate(to)) return c.json({ error: "Invalid date range" }, 400);
  if (!await categoryExists(c.env.DB, categoryId, userId)) return c.json({ error: "Not found" }, 404);
  if (subcategoryId !== null && !await subcategoryMatches(c.env.DB, userId, subcategoryId, categoryId)) {
    return c.json({ error: "Not found" }, 404);
  }
  const { results } = await c.env.DB.prepare(
    `SELECT substr(date, 1, ?1) AS period, SUM(amount_cents) AS total_cents, COUNT(*) AS transactions
     FROM transactions
     WHERE user_id = ?2 AND category_id = ?3
       AND (?4 IS NULL OR subcategory_id = ?4)
       AND (?5 IS NULL OR date >= ?5)
       AND (?6 IS NULL OR date <= ?6)
     GROUP BY period ORDER BY period`
  ).bind(period === "day" ? 10 : 7, userId, categoryId, subcategoryId, from, to).all();
  return c.json(results);
});
var LOAN_COLUMNS = "id, loan_type, lender, description, interest_rate_bp, initial_amount_cents, current_balance_cents, monthly_payment_cents, start_date, end_date";
var loanText = /* @__PURE__ */ __name((max) => (v) => typeof v === "string" && v.trim() !== "" && v.trim().length <= max ? v.trim() : void 0, "loanText");
var LOAN_FIELDS = {
  loan_type: loanText(100),
  lender: loanText(200),
  description: /* @__PURE__ */ __name((v) => typeof v === "string" && v.trim().length <= 500 ? v.trim() : void 0, "description"),
  interest_rate_bp: /* @__PURE__ */ __name((v) => Number.isInteger(v) && v >= 0 && v <= 1e4 ? v : void 0, "interest_rate_bp"),
  initial_amount_cents: /* @__PURE__ */ __name((v) => Number.isSafeInteger(v) && v > 0 ? v : void 0, "initial_amount_cents"),
  current_balance_cents: /* @__PURE__ */ __name((v) => Number.isSafeInteger(v) && v >= 0 ? v : void 0, "current_balance_cents"),
  monthly_payment_cents: /* @__PURE__ */ __name((v) => Number.isSafeInteger(v) && v >= 0 ? v : void 0, "monthly_payment_cents"),
  start_date: /* @__PURE__ */ __name((v) => isDate(v) ? v : void 0, "start_date"),
  end_date: /* @__PURE__ */ __name((v) => v === null || isDate(v) ? v : void 0, "end_date")
};
var OPTIONAL_LOAN_FIELDS = /* @__PURE__ */ new Set(["end_date", "description", "monthly_payment_cents"]);
function parseLoan(b, requireAll) {
  if (!b || typeof b !== "object") return null;
  const out = {};
  for (const [key, validate] of Object.entries(LOAN_FIELDS)) {
    if (!(key in b)) {
      if (requireAll && !OPTIONAL_LOAN_FIELDS.has(key)) return null;
      continue;
    }
    const v = validate(b[key]);
    if (v === void 0) return null;
    out[key] = v;
  }
  return Object.keys(out).length ? out : null;
}
__name(parseLoan, "parseLoan");
app.get("/api/loans", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT ${LOAN_COLUMNS} FROM loans WHERE user_id = ? ORDER BY loan_type COLLATE NOCASE, lender COLLATE NOCASE, id`
  ).bind(c.get("userId")).all();
  return c.json(results);
});
app.post("/api/loans", async (c) => {
  const f = parseLoan(await c.req.json().catch(() => null), true);
  if (!f) return c.json({ error: "Invalid loan" }, 400);
  if (f.end_date != null && f.end_date < f.start_date) {
    return c.json({ error: "The end date is before the start date" }, 400);
  }
  const row = await c.env.DB.prepare(
    `INSERT INTO loans (user_id, loan_type, lender, description, interest_rate_bp, initial_amount_cents, current_balance_cents, monthly_payment_cents, start_date, end_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING ${LOAN_COLUMNS}`
  ).bind(c.get("userId"), f.loan_type, f.lender, f.description ?? "", f.interest_rate_bp, f.initial_amount_cents, f.current_balance_cents, f.monthly_payment_cents ?? 0, f.start_date, f.end_date ?? null).first();
  return c.json(row, 201);
});
app.patch("/api/loans/:id", async (c) => {
  const f = parseLoan(await c.req.json().catch(() => null), false);
  if (!f) return c.json({ error: "Invalid loan" }, 400);
  const id = Number(c.req.param("id"));
  const existing = await c.env.DB.prepare("SELECT start_date, end_date FROM loans WHERE id = ? AND user_id = ?").bind(id, c.get("userId")).first();
  if (!existing) return c.json({ error: "Not found" }, 404);
  const start = f.start_date ?? existing.start_date;
  const end = "end_date" in f ? f.end_date : existing.end_date;
  if (end !== null && end < start) return c.json({ error: "The end date is before the start date" }, 400);
  const keys = Object.keys(f);
  await c.env.DB.prepare(`UPDATE loans SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ? AND user_id = ?`).bind(...keys.map((k) => f[k]), id, c.get("userId")).run();
  return c.body(null, 204);
});
app.delete("/api/loans/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM loans WHERE id = ? AND user_id = ?").bind(Number(c.req.param("id")), c.get("userId")).run();
  return c.body(null, 204);
});
app.post("/api/transfers", async (c) => {
  const b = await c.req.json().catch(() => null);
  if (!b || !isDate(b.date) || !Number.isSafeInteger(b.amount_cents) || b.amount_cents <= 0 || !Number.isInteger(b.from_account_id) || !Number.isInteger(b.to_account_id) || !Number.isInteger(b.category_id) || b.description != null && typeof b.description !== "string" || b.subcategory_id != null && !Number.isInteger(b.subcategory_id)) {
    return c.json({ error: "Invalid transfer" }, 400);
  }
  if (b.from_account_id === b.to_account_id) return c.json({ error: "Choose two different accounts" }, 400);
  const userId = c.get("userId");
  if (!await accountExists(c.env.DB, b.from_account_id, userId) || !await accountExists(c.env.DB, b.to_account_id, userId)) {
    return c.json({ error: "Unknown account" }, 400);
  }
  const category = await c.env.DB.prepare("SELECT name FROM categories WHERE id = ? AND user_id = ?").bind(b.category_id, userId).first();
  if (!category) return c.json({ error: "Unknown category" }, 400);
  if (category.name.trim().toLowerCase() !== "transfer") return c.json({ error: "A transfer needs the Transfer category" }, 400);
  const subcategoryId = await newSubcategory(c.env.DB, userId, b.subcategory_id, b.category_id);
  if (subcategoryId === void 0) return c.json({ error: "Unknown subcategory" }, 400);
  const description = (b.description ?? "").trim().slice(0, 500);
  const insert = c.env.DB.prepare(
    `INSERT INTO transactions (user_id, date, amount_cents, description, category_id, account_id, subcategory_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     RETURNING id, date, amount_cents, description, category_id, subcategory_id, account_id`
  );
  const [out, into] = await c.env.DB.batch([
    insert.bind(userId, b.date, -b.amount_cents, description, b.category_id, b.from_account_id, subcategoryId),
    insert.bind(userId, b.date, b.amount_cents, description, b.category_id, b.to_account_id, subcategoryId)
  ]);
  return c.json({ from: out.results[0], to: into.results[0] }, 201);
});
var KIND_SQL = `CASE WHEN t.amount_cents < 0 THEN 'expense'
       WHEN lower(trim(c.name)) IN ('salary', 'rewards', 'transfer') THEN 'income'
       ELSE 'expense' END`;
app.get("/api/summary", async (c) => {
  const period = c.req.query("period") ?? "month";
  if (period !== "month" && period !== "day") return c.json({ error: "Invalid period" }, 400);
  const len = period === "day" ? 10 : 7;
  const accountParam = c.req.query("account_id") ?? null;
  const accountId = accountParam === null ? null : Number(accountParam);
  if (accountId !== null && !Number.isInteger(accountId)) return c.json({ error: "Invalid account_id" }, 400);
  const listParam = c.req.query("account_ids") ?? null;
  const accountIds = listParam === null ? null : listParam.split(",").map(Number);
  if (accountIds !== null && (accountIds.length === 0 || accountIds.length > 500 || !accountIds.every((n) => Number.isInteger(n) && n > 0))) {
    return c.json({ error: "Invalid account_ids" }, 400);
  }
  const inList = accountIds === null ? "" : ` AND t.account_id IN (${accountIds.join(",")})`;
  const bySub = c.req.query("subcategories") === "1";
  const { results } = await c.env.DB.prepare(
    `SELECT COALESCE(c.name, 'Uncategorized') AS category,
            ${bySub ? "sc.name" : "NULL"} AS subcategory,
            substr(t.date, 1, ?1) AS month,
            ${KIND_SQL} AS kind,
            SUM(t.amount_cents) AS total_cents
     FROM transactions t LEFT JOIN categories c ON c.id = t.category_id${bySub ? " LEFT JOIN subcategories sc ON sc.id = t.subcategory_id" : ""}
     WHERE t.user_id = ?3 AND (?2 IS NULL OR t.account_id = ?2)${inList}
     GROUP BY category, subcategory, month, kind
     ORDER BY month, category`
  ).bind(len, accountId, c.get("userId")).all();
  return c.json(results);
});
var MAX_IMPORT = 500;
function parseImportItem(x) {
  if (!x || !isDate(x.date) || !Number.isInteger(x.amount_cents) || typeof x.description !== "string" || x.reference != null && (typeof x.reference !== "string" || x.reference.length > 100) || x.category_id != null && !Number.isInteger(x.category_id) || x.subcategory_id != null && !Number.isInteger(x.subcategory_id) || typeof x.suspicious !== "boolean" || !Number.isInteger(x.account_id)) {
    return null;
  }
  return {
    date: x.date,
    amount_cents: x.amount_cents,
    description: x.description.trim().slice(0, 500),
    reference: x.reference ? x.reference.trim() || null : null,
    category_id: x.category_id ?? null,
    subcategory_id: x.subcategory_id ?? null,
    suspicious: x.suspicious,
    account_id: x.account_id
  };
}
__name(parseImportItem, "parseImportItem");
async function sendSuspiciousEmail(env, userEmail, items) {
  if (!env.RESEND_API_KEY || !env.SUSPICIOUS_EMAIL_TO) {
    return { sent: false, reason: "Email is not configured" };
  }
  const to = env.EMAIL_FROM ? userEmail : userEmail === env.SUSPICIOUS_EMAIL_TO.toLowerCase() ? env.SUSPICIOUS_EMAIL_TO : null;
  if (!to) return { sent: false, reason: "Email alerts are not available for your account" };
  const lines = items.map(
    (t2) => `${t2.date}  ${(t2.amount_cents / 100).toFixed(2).padStart(10)}  ${t2.description}` + (t2.reference ? `  (ref ${t2.reference})` : "")
  );
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM || "Financial Dashboard <onboarding@resend.dev>",
        to: [to],
        subject: `Financial Dashboard: ${items.length} suspicious transaction(s) to investigate`,
        text: `These transactions were flagged as suspicious during import:

${lines.join("\n")}
`
      })
    });
    if (!res.ok) return { sent: false, reason: `Email service returned ${res.status}` };
    return { sent: true };
  } catch {
    return { sent: false, reason: "Could not reach email service" };
  }
}
__name(sendSuspiciousEmail, "sendSuspiciousEmail");
app.post("/api/transactions/import", async (c) => {
  const body = await c.req.json().catch(() => null);
  const list = body?.transactions;
  if (!Array.isArray(list) || list.length === 0 || list.length > MAX_IMPORT) {
    return c.json({ error: `Provide 1 to ${MAX_IMPORT} transactions` }, 400);
  }
  const items = [];
  for (const x of list) {
    const item = parseImportItem(x);
    if (!item) return c.json({ error: "Invalid transaction in import" }, 400);
    items.push(item);
  }
  const { results: accts } = await c.env.DB.prepare("SELECT id FROM bank_accounts WHERE user_id = ?").bind(c.get("userId")).all();
  const validAccounts = new Set(accts.map((r) => r.id));
  if (items.some((t2) => !validAccounts.has(t2.account_id))) {
    return c.json({ error: "Unknown account" }, 400);
  }
  const { results: cats } = await c.env.DB.prepare("SELECT id FROM categories WHERE user_id = ?").bind(c.get("userId")).all();
  const validIds = new Set(cats.map((r) => r.id));
  if (items.some((t2) => t2.category_id != null && !validIds.has(t2.category_id))) {
    return c.json({ error: "Unknown category" }, 400);
  }
  const { results: subs } = await c.env.DB.prepare("SELECT id, category_id FROM subcategories WHERE user_id = ?").bind(c.get("userId")).all();
  const subCategory = new Map(subs.map((r) => [r.id, r.category_id]));
  if (items.some((t2) => t2.subcategory_id != null && subCategory.get(t2.subcategory_id) !== t2.category_id)) {
    return c.json({ error: "Unknown subcategory" }, 400);
  }
  const stmt = c.env.DB.prepare(
    `INSERT OR IGNORE INTO transactions
       (user_id, date, amount_cents, description, category_id, reference, suspicious, account_id, subcategory_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const results = await c.env.DB.batch(
    items.map(
      (t2) => stmt.bind(
        c.get("userId"),
        t2.date,
        t2.amount_cents,
        t2.description,
        t2.category_id,
        t2.reference,
        t2.suspicious ? 1 : 0,
        t2.account_id,
        t2.subcategory_id
      )
    )
  );
  const inserted = items.filter((_, i) => (results[i].meta.changes ?? 0) > 0);
  const suspicious = inserted.filter((t2) => t2.suspicious);
  const email = suspicious.length ? await sendSuspiciousEmail(c.env, c.get("userEmail"), suspicious) : { sent: false, reason: "No suspicious transactions" };
  return c.json({
    imported: inserted.length,
    skipped_duplicates: items.length - inserted.length,
    suspicious: suspicious.length,
    email_sent: email.sent,
    email_note: email.reason ?? null
  });
});
app.patch("/api/transactions/:id", async (c) => {
  const b = await c.req.json().catch(() => null);
  const invalid2 = /* @__PURE__ */ __name(() => c.json({ error: "Invalid transaction" }, 400), "invalid");
  if (!b || typeof b !== "object") return invalid2();
  const sets = [];
  const vals = [];
  if ("date" in b) {
    if (!isDate(b.date)) return invalid2();
    sets.push("date = ?");
    vals.push(b.date);
  }
  if ("amount_cents" in b) {
    if (!Number.isInteger(b.amount_cents)) return invalid2();
    sets.push("amount_cents = ?");
    vals.push(b.amount_cents);
  }
  if ("description" in b) {
    if (typeof b.description !== "string") return invalid2();
    sets.push("description = ?");
    vals.push(b.description.trim().slice(0, 500));
  }
  if ("category_id" in b) {
    if (b.category_id !== null && !Number.isInteger(b.category_id)) return invalid2();
    if (b.category_id !== null && !await categoryExists(c.env.DB, b.category_id, c.get("userId"))) {
      return c.json({ error: "Unknown category" }, 400);
    }
    sets.push("category_id = ?");
    vals.push(b.category_id);
  }
  if ("account_id" in b) {
    if (!Number.isInteger(b.account_id)) return invalid2();
    if (!await accountExists(c.env.DB, b.account_id, c.get("userId"))) return c.json({ error: "Unknown account" }, 400);
    sets.push("account_id = ?");
    vals.push(b.account_id);
  }
  const sub = await updatedSubcategory(c.env.DB, c.get("userId"), "transactions", Number(c.req.param("id")), b);
  if ("error" in sub) return c.json({ error: sub.error }, 400);
  if ("value" in sub) {
    sets.push("subcategory_id = ?");
    vals.push(sub.value);
  }
  if (sets.length === 0) return invalid2();
  const res = await c.env.DB.prepare(`UPDATE transactions SET ${sets.join(", ")} WHERE id = ? AND user_id = ?`).bind(...vals, Number(c.req.param("id")), c.get("userId")).run();
  if (!res.meta.changes) return c.json({ error: "Not found" }, 404);
  return c.body(null, 204);
});
app.delete("/api/transactions/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM transactions WHERE id = ? AND user_id = ?").bind(Number(c.req.param("id")), c.get("userId")).run();
  return c.body(null, 204);
});
app.get("/api/monthly-payments", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT p.id, p.account_id, a.name AS account, p.where_to, p.what_for,
            p.category_id, c.name AS category, p.subcategory_id, sc.name AS subcategory,
            p.amount_cents, p.frequency, p.start_date, p.end_date
     FROM monthly_payments p
       JOIN bank_accounts a ON a.id = p.account_id
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN subcategories sc ON sc.id = p.subcategory_id
     WHERE p.user_id = ?
     ORDER BY p.start_date, p.id`
  ).bind(c.get("userId")).all();
  return c.json(results);
});
app.post("/api/monthly-payments", async (c) => {
  const b = await c.req.json().catch(() => null);
  const whereTo = typeof b?.where_to === "string" ? b.where_to.trim() : "";
  const whatFor = b?.what_for == null ? "" : b.what_for;
  if (!b || !whereTo || whereTo.length > 200 || typeof whatFor !== "string" || whatFor.length > 200 || !Number.isInteger(b.account_id) || !Number.isInteger(b.amount_cents) || b.amount_cents <= 0 || typeof b.frequency !== "string" || !FREQUENCIES.includes(b.frequency) || !isDate(b.start_date) || b.end_date != null && !isDate(b.end_date) || b.category_id != null && !Number.isInteger(b.category_id) || b.subcategory_id != null && !Number.isInteger(b.subcategory_id)) {
    return c.json({ error: "Invalid monthly payment" }, 400);
  }
  if (b.end_date != null && b.end_date < b.start_date) {
    return c.json({ error: "The end date is before the start date" }, 400);
  }
  if (!await accountExists(c.env.DB, b.account_id, c.get("userId"))) {
    return c.json({ error: "Unknown account" }, 400);
  }
  if (b.category_id != null && !await categoryExists(c.env.DB, b.category_id, c.get("userId"))) {
    return c.json({ error: "Unknown category" }, 400);
  }
  const subcategoryId = await newSubcategory(c.env.DB, c.get("userId"), b.subcategory_id, b.category_id ?? null);
  if (subcategoryId === void 0) return c.json({ error: "Unknown subcategory" }, 400);
  const row = await c.env.DB.prepare(
    `INSERT INTO monthly_payments
       (user_id, account_id, where_to, what_for, amount_cents, frequency, start_date, end_date, category_id, subcategory_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     RETURNING id, account_id, where_to, what_for, category_id, subcategory_id, amount_cents, frequency, start_date,
               end_date`
  ).bind(
    c.get("userId"),
    b.account_id,
    whereTo,
    whatFor.trim(),
    b.amount_cents,
    b.frequency,
    b.start_date,
    b.end_date ?? null,
    b.category_id ?? null,
    subcategoryId
  ).first();
  return c.json(row, 201);
});
app.patch("/api/monthly-payments/:id", async (c) => {
  const b = await c.req.json().catch(() => null);
  const invalid2 = /* @__PURE__ */ __name(() => c.json({ error: "Invalid monthly payment" }, 400), "invalid");
  if (!b || typeof b !== "object") return invalid2();
  const sets = [];
  const vals = [];
  if ("account_id" in b) {
    if (!Number.isInteger(b.account_id)) return invalid2();
    if (!await accountExists(c.env.DB, b.account_id, c.get("userId"))) return c.json({ error: "Unknown account" }, 400);
    sets.push("account_id = ?");
    vals.push(b.account_id);
  }
  if ("category_id" in b) {
    if (b.category_id !== null && !Number.isInteger(b.category_id)) return invalid2();
    if (b.category_id !== null && !await categoryExists(c.env.DB, b.category_id, c.get("userId"))) {
      return c.json({ error: "Unknown category" }, 400);
    }
    sets.push("category_id = ?");
    vals.push(b.category_id);
  }
  if ("where_to" in b) {
    const v = typeof b.where_to === "string" ? b.where_to.trim() : "";
    if (!v || v.length > 200) return invalid2();
    sets.push("where_to = ?");
    vals.push(v);
  }
  if ("what_for" in b) {
    if (typeof b.what_for !== "string" || b.what_for.length > 200) return invalid2();
    sets.push("what_for = ?");
    vals.push(b.what_for.trim());
  }
  if ("amount_cents" in b) {
    if (!Number.isInteger(b.amount_cents) || b.amount_cents <= 0) return invalid2();
    sets.push("amount_cents = ?");
    vals.push(b.amount_cents);
  }
  if ("frequency" in b) {
    if (typeof b.frequency !== "string" || !FREQUENCIES.includes(b.frequency)) return invalid2();
    sets.push("frequency = ?");
    vals.push(b.frequency);
  }
  if ("start_date" in b) {
    if (!isDate(b.start_date)) return invalid2();
    sets.push("start_date = ?");
    vals.push(b.start_date);
  }
  if ("end_date" in b) {
    if (b.end_date !== null && !isDate(b.end_date)) return invalid2();
    sets.push("end_date = ?");
    vals.push(b.end_date);
  }
  if ("start_date" in b || "end_date" in b) {
    const existing = await c.env.DB.prepare("SELECT start_date, end_date FROM monthly_payments WHERE id = ? AND user_id = ?").bind(Number(c.req.param("id")), c.get("userId")).first();
    if (!existing) return c.json({ error: "Not found" }, 404);
    const start = "start_date" in b ? b.start_date : existing.start_date;
    const end = "end_date" in b ? b.end_date : existing.end_date;
    if (start && end && end < start) return c.json({ error: "The end date is before the start date" }, 400);
  }
  const sub = await updatedSubcategory(c.env.DB, c.get("userId"), "monthly_payments", Number(c.req.param("id")), b);
  if ("error" in sub) return c.json({ error: sub.error }, 400);
  if ("value" in sub) {
    sets.push("subcategory_id = ?");
    vals.push(sub.value);
  }
  if (sets.length === 0) return invalid2();
  const res = await c.env.DB.prepare(`UPDATE monthly_payments SET ${sets.join(", ")} WHERE id = ? AND user_id = ?`).bind(...vals, Number(c.req.param("id")), c.get("userId")).run();
  if (!res.meta.changes) return c.json({ error: "Not found" }, 404);
  return c.body(null, 204);
});
app.delete("/api/monthly-payments/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM monthly_payments WHERE id = ? AND user_id = ?").bind(Number(c.req.param("id")), c.get("userId")).run();
  return c.body(null, 204);
});
var FREQUENCIES = ["weekly", "biweekly", "semimonthly", "monthly", "quarterly", "semiannual", "yearly", "biennial", "triennial"];
var text = /* @__PURE__ */ __name((max) => (v) => typeof v === "string" && v.trim() !== "" && v.trim().length <= max ? v.trim() : void 0, "text");
var INCOME_FIELDS = {
  who: text(100),
  where_from: text(200),
  frequency: /* @__PURE__ */ __name((v) => typeof v === "string" && FREQUENCIES.includes(v) ? v : void 0, "frequency"),
  amount_cents: /* @__PURE__ */ __name((v) => Number.isInteger(v) && v > 0 ? v : void 0, "amount_cents"),
  category_id: /* @__PURE__ */ __name((v) => v === null || Number.isInteger(v) ? v : void 0, "category_id"),
  start_date: /* @__PURE__ */ __name((v) => v === null || isDate(v) ? v : void 0, "start_date"),
  end_date: /* @__PURE__ */ __name((v) => v === null || isDate(v) ? v : void 0, "end_date"),
  account_id: /* @__PURE__ */ __name((v) => v === null || Number.isInteger(v) ? v : void 0, "account_id"),
  subcategory_id: /* @__PURE__ */ __name((v) => v === null || Number.isInteger(v) ? v : void 0, "subcategory_id")
};
var OPTIONAL_INCOME_FIELDS = /* @__PURE__ */ new Set(["category_id", "subcategory_id", "start_date", "end_date", "account_id"]);
function parseIncome(b, requireAll) {
  if (!b || typeof b !== "object") return null;
  const out = {};
  for (const [key, validate] of Object.entries(INCOME_FIELDS)) {
    if (!(key in b)) {
      if (requireAll && !OPTIONAL_INCOME_FIELDS.has(key)) return null;
      continue;
    }
    const v = validate(b[key]);
    if (v === void 0) return null;
    out[key] = v;
  }
  return Object.keys(out).length ? out : null;
}
__name(parseIncome, "parseIncome");
app.get("/api/income-sources", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT s.id, s.who, s.where_from, s.frequency, s.amount_cents, s.start_date, s.end_date, s.category_id,
            c.name AS category, s.subcategory_id, sc.name AS subcategory, s.account_id, a.name AS account
     FROM income_sources s
       LEFT JOIN categories c ON c.id = s.category_id
       LEFT JOIN subcategories sc ON sc.id = s.subcategory_id
       LEFT JOIN bank_accounts a ON a.id = s.account_id
     WHERE s.user_id = ?
     ORDER BY s.start_date, s.id`
  ).bind(c.get("userId")).all();
  return c.json(results);
});
app.post("/api/income-sources", async (c) => {
  const f = parseIncome(await c.req.json().catch(() => null), true);
  if (!f) return c.json({ error: "Invalid income source" }, 400);
  const categoryId = f.category_id ?? null;
  if (categoryId !== null && !await categoryExists(c.env.DB, categoryId, c.get("userId"))) {
    return c.json({ error: "Unknown category" }, 400);
  }
  const accountId = f.account_id ?? null;
  if (accountId !== null && !await accountExists(c.env.DB, accountId, c.get("userId"))) {
    return c.json({ error: "Unknown account" }, 400);
  }
  const subcategoryId = await newSubcategory(c.env.DB, c.get("userId"), f.subcategory_id, categoryId);
  if (subcategoryId === void 0) return c.json({ error: "Unknown subcategory" }, 400);
  if (f.end_date != null && f.start_date != null && f.end_date < f.start_date) {
    return c.json({ error: "The end date is before the start date" }, 400);
  }
  const row = await c.env.DB.prepare(
    `INSERT INTO income_sources (user_id, who, where_from, frequency, amount_cents, category_id, subcategory_id, start_date, end_date, account_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     RETURNING id, who, where_from, frequency, amount_cents, category_id, subcategory_id, start_date, end_date, account_id`
  ).bind(c.get("userId"), f.who, f.where_from, f.frequency, f.amount_cents, categoryId, subcategoryId, f.start_date ?? null, f.end_date ?? null, accountId).first();
  return c.json(row, 201);
});
app.patch("/api/income-sources/:id", async (c) => {
  const raw2 = await c.req.json().catch(() => null);
  const f = parseIncome(raw2, false);
  if (!f) return c.json({ error: "Invalid income source" }, 400);
  delete f.subcategory_id;
  const sub = await updatedSubcategory(c.env.DB, c.get("userId"), "income_sources", Number(c.req.param("id")), raw2);
  if ("error" in sub) return c.json({ error: sub.error }, 400);
  if ("value" in sub) f.subcategory_id = sub.value;
  if (f.category_id != null && !await categoryExists(c.env.DB, f.category_id, c.get("userId"))) {
    return c.json({ error: "Unknown category" }, 400);
  }
  if (f.account_id != null && !await accountExists(c.env.DB, f.account_id, c.get("userId"))) {
    return c.json({ error: "Unknown account" }, 400);
  }
  if ("start_date" in f || "end_date" in f) {
    const existing = await c.env.DB.prepare("SELECT start_date, end_date FROM income_sources WHERE id = ? AND user_id = ?").bind(Number(c.req.param("id")), c.get("userId")).first();
    if (!existing) return c.json({ error: "Not found" }, 404);
    const start = "start_date" in f ? f.start_date : existing.start_date;
    const end = "end_date" in f ? f.end_date : existing.end_date;
    if (start && end && end < start) return c.json({ error: "The end date is before the start date" }, 400);
  }
  const keys = Object.keys(f);
  const res = await c.env.DB.prepare(
    `UPDATE income_sources SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ? AND user_id = ?`
  ).bind(...keys.map((k) => f[k]), Number(c.req.param("id")), c.get("userId")).run();
  if (!res.meta.changes) return c.json({ error: "Not found" }, 404);
  return c.body(null, 204);
});
app.delete("/api/income-sources/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM income_sources WHERE id = ? AND user_id = ?").bind(Number(c.req.param("id")), c.get("userId")).run();
  return c.body(null, 204);
});
var index_default = app;
export {
  index_default as default
};
//# sourceMappingURL=index.js.map
