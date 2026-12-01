from langchain_community.document_loaders import PyPDFLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from dotenv import load_dotenv
from langchain_community.embeddings import FastEmbedEmbeddings
from langchain_chroma import Chroma
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain.prompts import PromptTemplate
from langchain.chains import RetrievalQA
import os

load_dotenv()
key = os.getenv("GOOGLE_API_KEY")
if not key:
    raise RuntimeError("GOOGLE_API_KEY is not set (add it to server/.env)")
os.environ["GOOGLE_API_KEY"] = key

GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
EMBED_MODEL = "sentence-transformers/all-MiniLM-L6-v2"
# Model files live next to the code so the deploy build can download them once.
EMBED_CACHE = os.getenv("FASTEMBED_CACHE", os.path.join(os.path.dirname(os.path.abspath(__file__)), ".fastembed_cache"))

_embedding = None


def get_embedding():
    # Same MiniLM model (384-dim), run with ONNX via fastembed instead of PyTorch:
    # far less RAM, so it fits small hosts. Loaded once per process.
    global _embedding
    if _embedding is None:
        _embedding = FastEmbedEmbeddings(model_name=EMBED_MODEL, cache_dir=EMBED_CACHE)
    return _embedding


def process_pdf_rag(path, persist_dir):
    loader = PyPDFLoader(path)  # one Document per page, keeps page numbers
    docs = loader.load()

    text_splitter = RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=200)
    chunks = text_splitter.split_documents(docs)
    if not chunks:
        raise ValueError("No text could be extracted from this PDF (is it a scanned image?)")

    Chroma.from_documents(documents=chunks, embedding=get_embedding(), persist_directory=persist_dir)
    return {"pages": len(docs), "chunks": len(chunks)}


def load_vector_store(persist_dir):
    vector_store = Chroma(embedding_function=get_embedding(), persist_directory=persist_dir)
    return vector_store.as_retriever(search_kwargs={"k": 4})


def build_qa_chain(retriever):
    prompt = PromptTemplate(
        input_variables=["context", "question"],
        template='''
        You are a knowledgeable assistant. Use the information provided in the PDF excerpt below to answer the question as clearly and accurately as possible.

        PDF Context:
        {context}

        Question:
        {question}

        Answer in 2–4 well-formed sentences. Do not add information that is not present in the context.
        If the context does not contain the answer, say so briefly.
        '''
    )

    # transport="rest": the default gRPC transport stalls ~75s per call on some networks.
    llm = ChatGoogleGenerativeAI(model=GEMINI_MODEL, temperature=0.3, google_api_key=key, transport="rest", timeout=60)
    return RetrievalQA.from_chain_type(
        llm=llm,
        retriever=retriever,
        return_source_documents=True,
        chain_type_kwargs={"prompt": prompt},
        chain_type="stuff",
    )
