from flask import Flask, request, jsonify
from flask_cors import CORS
import requests
from model import build_qa_chain, load_vector_store, process_pdf_rag
import os
import re
import tempfile
import uuid

app = Flask(__name__)
CORS(app)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
STORE_ROOT = os.path.join(BASE_DIR, "vectorstores")


def safe_id(value):
    # Only allow simple ids so a store path can never escape STORE_ROOT.
    value = str(value or "")
    return value if re.fullmatch(r"[A-Za-z0-9_-]{1,64}", value) else None


def download_pdf_from_url(url):
    response = requests.get(url, timeout=60)
    response.raise_for_status()
    fd, local_path = tempfile.mkstemp(suffix=".pdf")
    with os.fdopen(fd, "wb") as f:
        f.write(response.content)
    return local_path


@app.route('/health')
def health():
    return jsonify({"ok": True})


@app.route('/savedoc', methods=["POST"])
def savedoc():
    local_path = None
    try:
        data = request.get_json()
        # Accept {"url": ..., "id": ...} or (legacy) a bare URL string.
        url = data.get("url") if isinstance(data, dict) else data
        doc_id = safe_id(data.get("id")) if isinstance(data, dict) else None
        doc_id = doc_id or uuid.uuid4().hex
        if not url:
            return jsonify({"error": "url is required"}), 400

        local_path = download_pdf_from_url(url)
        persist_dir = os.path.join(STORE_ROOT, doc_id)
        stats = process_pdf_rag(local_path, persist_dir)

        print(f"pdf saved -> {persist_dir} {stats}")
        return jsonify({"message": "document is uploaded successfully", "store": doc_id, **stats})

    except Exception as e:
        print(e)
        return jsonify({"error": str(e)}), 500
    finally:
        if local_path and os.path.exists(local_path):
            os.remove(local_path)


@app.route('/askquestion', methods=["POST"])
def ask():
    try:
        data = request.get_json() or {}
        question = (data.get("question") or "").strip()
        store = safe_id(data.get("store"))
        if not question:
            return jsonify({"error": "question is required"}), 400
        persist_dir = os.path.join(STORE_ROOT, store) if store else None
        if not persist_dir or not os.path.isdir(persist_dir):
            return jsonify({"error": "document not found, please upload it again"}), 404

        chain = build_qa_chain(load_vector_store(persist_dir))
        result = chain.invoke({"query": question})

        pages = sorted({d.metadata.get("page") + 1 for d in result.get("source_documents", [])
                        if isinstance(d.metadata.get("page"), int)})
        return jsonify({"answer": result["result"], "pages": pages})

    except Exception as e:
        print(e)
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    app.run(port=int(os.getenv("FLASK_PORT", "5000")), debug=True)
