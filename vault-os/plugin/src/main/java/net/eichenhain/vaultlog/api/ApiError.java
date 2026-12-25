package net.eichenhain.vaultlog.api;

import com.google.gson.JsonObject;

/** Eine Absage an die Weboberfläche: Statuscode und ein Schlüssel, den sie in Worte fasst. (Opus 5.6) */
public final class ApiError extends RuntimeException {

    private static final long serialVersionUID = 1L;

    final int status;
    final transient JsonObject body = new JsonObject();

    public ApiError(int status, String key) {
        super(key, null, false, false);
        this.status = status;
        body.addProperty("error", key);
    }

    public ApiError with(String name, String value) {
        body.addProperty(name, value);
        return this;
    }

    public ApiError with(String name, Number value) {
        body.addProperty(name, value);
        return this;
    }
}
