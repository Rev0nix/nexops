export function validate(schema, source = "body") {
  return (req, _res, next) => {
    try {
      const parsed = schema.parse(req[source]);
      req.validated = req.validated || {};
      req.validated[source] = parsed;
      next();
    } catch (err) {
      next(err);
    }
  };
}
