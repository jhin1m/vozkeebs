FROM python:3.13-slim@sha256:168d3a5d10f2152f8e8d77b6843ac82c22a846cfefeef7afdf9aa630404e82a7
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 CRAWLER_DATA=/data
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir --only-binary :all: -r requirements.txt
COPY crawl.py extract.py geekhack.py images.py net.py store.py validate.py ./
USER 1000:1000
CMD ["python", "crawl.py"]
