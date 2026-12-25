FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 clang-14 clang-format-14 clang-tidy-14 libclang-rt-14-dev g++ && rm -rf /var/lib/apt/lists/*
COPY driver.py /driver.py
ENV TMPDIR=/work HOME=/work ASAN_OPTIONS=detect_leaks=0 UBSAN_OPTIONS=halt_on_error=1
WORKDIR /work
USER 65534:65534
ENTRYPOINT ["timeout","-k","1","35","python3","-I","/driver.py"]
